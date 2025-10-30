use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};
use crate::{
    state::{Platform, CreatorProfile, Membership, PaymentEscrow},
    constants::*,
    error::ErrorCode,
};

/// Process periodic payment from escrow to creator
/// Can be called by anyone when payment is due (permissionless crank)
#[derive(Accounts)]
pub struct ProcessEscrowPayment<'info> {
    #[account(
        seeds = [PLATFORM_SEED.as_bytes()],
        bump = platform.bump
    )]
    pub platform: Account<'info, Platform>,

    #[account(
        mut,
        seeds = [CREATOR_SEED.as_bytes(), creator.key().as_ref()],
        bump = creator_profile.bump
    )]
    pub creator_profile: Account<'info, CreatorProfile>,

    /// CHECK: Creator's wallet
    pub creator: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [
            MEMBERSHIP_SEED.as_bytes(),
            creator.key().as_ref(),
            payment_escrow.member.as_ref(),
        ],
        bump = membership.bump
    )]
    pub membership: Account<'info, Membership>,

    #[account(
        mut,
        seeds = [
            ESCROW_SEED.as_bytes(),
            membership.key().as_ref()
        ],
        bump = payment_escrow.bump,
        constraint = payment_escrow.is_active @ ErrorCode::EscrowNotActive,
        constraint = payment_escrow.membership == membership.key() @ ErrorCode::InvalidEscrowMembership
    )]
    pub payment_escrow: Account<'info, PaymentEscrow>,

    /// Escrow's USDC token account (holds member's funds)
    #[account(
        mut,
        constraint = escrow_usdc_account.owner == payment_escrow.key() @ ErrorCode::InvalidEscrowAccount
    )]
    pub escrow_usdc_account: Account<'info, TokenAccount>,

    /// Creator's USDC token account (receives payment minus fee)
    #[account(
        mut,
        constraint = creator_usdc_account.owner == creator_profile.treasury @ ErrorCode::InvalidCreatorTreasury
    )]
    pub creator_usdc_account: Account<'info, TokenAccount>,

    /// Platform's USDC token account (receives platform fee)
    #[account(
        mut,
        constraint = platform_usdc_account.owner == platform.treasury @ ErrorCode::InvalidPlatformTreasury
    )]
    pub platform_usdc_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<ProcessEscrowPayment>) -> Result<()> {
    let payment_escrow = &mut ctx.accounts.payment_escrow;
    let membership = &mut ctx.accounts.membership;
    let platform = &ctx.accounts.platform;
    let creator_profile = &mut ctx.accounts.creator_profile;

    let clock = Clock::get()?;
    let current_time = clock.unix_timestamp;

    // Check if payment is due
    require!(
        payment_escrow.is_payment_due(current_time),
        ErrorCode::PaymentNotDue
    );

    // Check if escrow has sufficient balance
    require!(
        payment_escrow.has_sufficient_balance(),
        ErrorCode::InsufficientEscrowBalance
    );

    let payment_amount = payment_escrow.payment_amount;

    // Calculate fee split
    let platform_fee_bps = platform.platform_fee_bps as u64;
    let platform_amount = payment_amount
        .checked_mul(platform_fee_bps)
        .ok_or(ErrorCode::ArithmeticOverflow)?
        .checked_div(BPS_DENOMINATOR)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    let creator_amount = payment_amount
        .checked_sub(platform_amount)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    // Create signer seeds for escrow PDA
    let membership_key = membership.key();
    let seeds = &[
        ESCROW_SEED.as_bytes(),
        membership_key.as_ref(),
        &[payment_escrow.bump],
    ];
    let signer = &[&seeds[..]];

    // Transfer to creator from escrow
    let transfer_to_creator = Transfer {
        from: ctx.accounts.escrow_usdc_account.to_account_info(),
        to: ctx.accounts.creator_usdc_account.to_account_info(),
        authority: payment_escrow.to_account_info(),
    };
    let cpi_ctx_creator = CpiContext::new_with_signer(
        ctx.accounts.token_program.to_account_info(),
        transfer_to_creator,
        signer,
    );
    token::transfer(cpi_ctx_creator, creator_amount)?;

    // Transfer to platform from escrow
    let transfer_to_platform = Transfer {
        from: ctx.accounts.escrow_usdc_account.to_account_info(),
        to: ctx.accounts.platform_usdc_account.to_account_info(),
        authority: payment_escrow.to_account_info(),
    };
    let cpi_ctx_platform = CpiContext::new_with_signer(
        ctx.accounts.token_program.to_account_info(),
        transfer_to_platform,
        signer,
    );
    token::transfer(cpi_ctx_platform, platform_amount)?;

    // Update escrow state
    payment_escrow.escrow_balance = payment_escrow.escrow_balance
        .checked_sub(payment_amount)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    payment_escrow.last_payment_time = current_time;
    payment_escrow.next_payment_time = current_time
        .checked_add(payment_escrow.payment_interval)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    payment_escrow.payment_count = payment_escrow.payment_count
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    // If balance is insufficient for next payment, deactivate escrow
    if !payment_escrow.has_sufficient_balance() {
        payment_escrow.is_active = false;
        msg!("Escrow deactivated: insufficient balance for next payment");
    }

    // Extend membership expiry
    let duration = match membership.tier {
        crate::state::MembershipTier::Bronze => creator_profile.bronze_duration,
        crate::state::MembershipTier::Silver => creator_profile.silver_duration,
        crate::state::MembershipTier::Gold => creator_profile.gold_duration,
    };

    membership.expiry_time = membership.expiry_time
        .checked_add(duration)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    membership.renewal_count = membership.renewal_count
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    // Update creator revenue
    creator_profile.total_revenue = creator_profile.total_revenue
        .checked_add(creator_amount)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    msg!(
        "Escrow payment #{} processed: {} USDC (Creator: {}, Platform: {})",
        payment_escrow.payment_count,
        payment_amount,
        creator_amount,
        platform_amount
    );

    Ok(())
}
