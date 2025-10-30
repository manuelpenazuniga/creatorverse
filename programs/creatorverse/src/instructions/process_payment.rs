use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};
use crate::{
    state::{Platform, CreatorProfile, Membership, PaymentRecord, PaymentType},
    constants::*,
    error::ErrorCode,
};

/// Process USDC payment for membership with automatic fee splitting
/// This handles the core payment logic: collecting USDC from member and distributing to creator/platform
#[derive(Accounts)]
#[instruction(payment_id: u64)]
pub struct ProcessPayment<'info> {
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

    /// CHECK: Creator's wallet for PDA derivation
    pub creator: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [
            MEMBERSHIP_SEED.as_bytes(),
            creator.key().as_ref(),
            member.key().as_ref(),
        ],
        bump = membership.bump
    )]
    pub membership: Account<'info, Membership>,

    #[account(
        init,
        payer = member,
        space = PaymentRecord::LEN,
        seeds = [
            PAYMENT_SEED.as_bytes(),
            membership.key().as_ref(),
            &payment_id.to_le_bytes()
        ],
        bump
    )]
    pub payment_record: Account<'info, PaymentRecord>,

    /// Member's USDC token account (source of payment)
    #[account(
        mut,
        constraint = member_usdc_account.mint == usdc_mint.key() @ ErrorCode::InvalidUsdcMint,
        constraint = member_usdc_account.owner == member.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub member_usdc_account: Account<'info, TokenAccount>,

    /// Creator's USDC token account (receives payment minus platform fee)
    #[account(
        mut,
        constraint = creator_usdc_account.mint == usdc_mint.key() @ ErrorCode::InvalidUsdcMint,
        constraint = creator_usdc_account.owner == creator_profile.treasury @ ErrorCode::InvalidCreatorTreasury
    )]
    pub creator_usdc_account: Account<'info, TokenAccount>,

    /// Platform's USDC token account (receives platform fee)
    #[account(
        mut,
        constraint = platform_usdc_account.mint == usdc_mint.key() @ ErrorCode::InvalidUsdcMint,
        constraint = platform_usdc_account.owner == platform.treasury @ ErrorCode::InvalidPlatformTreasury
    )]
    pub platform_usdc_account: Account<'info, TokenAccount>,

    /// USDC mint account for validation
    /// CHECK: This is the USDC mint address, validated in constraints
    pub usdc_mint: AccountInfo<'info>,

    #[account(mut)]
    pub member: Signer<'info>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct ProcessPaymentParams {
    pub payment_id: u64,
    pub payment_type: PaymentType,
    pub expected_amount: u64,  // For validation
}

pub fn handler(
    ctx: Context<ProcessPayment>,
    params: ProcessPaymentParams,
) -> Result<()> {
    let platform = &ctx.accounts.platform;
    let creator_profile = &mut ctx.accounts.creator_profile;
    let membership = &ctx.accounts.membership;

    // Get the price based on membership tier
    let tier_price = match membership.tier {
        crate::state::MembershipTier::Bronze => creator_profile.bronze_price,
        crate::state::MembershipTier::Silver => creator_profile.silver_price,
        crate::state::MembershipTier::Gold => creator_profile.gold_price,
    };

    // Validate payment amount matches expected tier price
    require!(
        params.expected_amount == tier_price,
        ErrorCode::PaymentAmountMismatch
    );

    // Calculate fee split
    let platform_fee_bps = platform.platform_fee_bps as u64;
    let platform_amount = tier_price
        .checked_mul(platform_fee_bps)
        .ok_or(ErrorCode::ArithmeticOverflow)?
        .checked_div(BPS_DENOMINATOR)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    let creator_amount = tier_price
        .checked_sub(platform_amount)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    msg!(
        "Payment split - Total: {}, Creator: {}, Platform: {}",
        tier_price,
        creator_amount,
        platform_amount
    );

    // Transfer to creator
    let transfer_to_creator = Transfer {
        from: ctx.accounts.member_usdc_account.to_account_info(),
        to: ctx.accounts.creator_usdc_account.to_account_info(),
        authority: ctx.accounts.member.to_account_info(),
    };
    let cpi_ctx_creator = CpiContext::new(
        ctx.accounts.token_program.to_account_info(),
        transfer_to_creator,
    );
    token::transfer(cpi_ctx_creator, creator_amount)?;

    // Transfer to platform treasury
    let transfer_to_platform = Transfer {
        from: ctx.accounts.member_usdc_account.to_account_info(),
        to: ctx.accounts.platform_usdc_account.to_account_info(),
        authority: ctx.accounts.member.to_account_info(),
    };
    let cpi_ctx_platform = CpiContext::new(
        ctx.accounts.token_program.to_account_info(),
        transfer_to_platform,
    );
    token::transfer(cpi_ctx_platform, platform_amount)?;

    // Update creator profile revenue
    creator_profile.total_revenue = creator_profile.total_revenue
        .checked_add(creator_amount)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    // Create payment record
    let clock = Clock::get()?;
    let payment_record = &mut ctx.accounts.payment_record;
    payment_record.membership = membership.key();
    payment_record.payer = ctx.accounts.member.key();
    payment_record.creator = ctx.accounts.creator.key();
    payment_record.total_amount = tier_price;
    payment_record.creator_amount = creator_amount;
    payment_record.platform_amount = platform_amount;
    payment_record.timestamp = clock.unix_timestamp;
    payment_record.payment_type = params.payment_type;
    payment_record.tx_signature = String::from(""); // Can be set by client
    payment_record.bump = ctx.bumps.payment_record;

    msg!(
        "Payment processed: {} USDC for {} membership (type: {})",
        tier_price,
        membership.tier.as_str(),
        params.payment_type.as_str()
    );

    Ok(())
}
