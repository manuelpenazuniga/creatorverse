use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};
use crate::{
    state::{CreatorProfile, Membership, PaymentEscrow},
    constants::*,
    error::ErrorCode,
};

/// Setup escrow for recurring/subscription payments
/// Member deposits USDC into escrow, which auto-pays creator on schedule
#[derive(Accounts)]
pub struct SetupEscrow<'info> {
    #[account(
        seeds = [CREATOR_SEED.as_bytes(), creator.key().as_ref()],
        bump = creator_profile.bump
    )]
    pub creator_profile: Account<'info, CreatorProfile>,

    /// CHECK: Creator's wallet
    pub creator: AccountInfo<'info>,

    #[account(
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
        space = PaymentEscrow::LEN,
        seeds = [
            ESCROW_SEED.as_bytes(),
            membership.key().as_ref()
        ],
        bump
    )]
    pub payment_escrow: Account<'info, PaymentEscrow>,

    /// Escrow's USDC token account (holds member's deposited funds)
    #[account(
        init,
        payer = member,
        token::mint = usdc_mint,
        token::authority = payment_escrow,
    )]
    pub escrow_usdc_account: Account<'info, TokenAccount>,

    /// Member's USDC token account (funds the escrow)
    #[account(
        mut,
        constraint = member_usdc_account.owner == member.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub member_usdc_account: Account<'info, TokenAccount>,

    /// USDC mint
    /// CHECK: Validated by token account constraint
    pub usdc_mint: AccountInfo<'info>,

    #[account(mut)]
    pub member: Signer<'info>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct SetupEscrowParams {
    pub deposit_amount: u64,      // Initial USDC deposit
    pub payment_interval: i64,    // Seconds between payments (e.g., 30 days)
}

pub fn handler(
    ctx: Context<SetupEscrow>,
    params: SetupEscrowParams,
) -> Result<()> {
    let membership = &ctx.accounts.membership;
    let creator_profile = &ctx.accounts.creator_profile;

    // Get tier price for payment amount
    let payment_amount = match membership.tier {
        crate::state::MembershipTier::Bronze => creator_profile.bronze_price,
        crate::state::MembershipTier::Silver => creator_profile.silver_price,
        crate::state::MembershipTier::Gold => creator_profile.gold_price,
    };

    // Validate deposit covers at least one payment
    require!(
        params.deposit_amount >= payment_amount,
        ErrorCode::InsufficientEscrowDeposit
    );

    // Validate payment interval is reasonable (min 1 day, max 365 days)
    require!(
        params.payment_interval >= MIN_MEMBERSHIP_DURATION
            && params.payment_interval <= MAX_MEMBERSHIP_DURATION,
        ErrorCode::InvalidMembershipDuration
    );

    // Transfer USDC from member to escrow
    let transfer_to_escrow = Transfer {
        from: ctx.accounts.member_usdc_account.to_account_info(),
        to: ctx.accounts.escrow_usdc_account.to_account_info(),
        authority: ctx.accounts.member.to_account_info(),
    };
    let cpi_ctx = CpiContext::new(
        ctx.accounts.token_program.to_account_info(),
        transfer_to_escrow,
    );
    token::transfer(cpi_ctx, params.deposit_amount)?;

    // Initialize escrow account
    let clock = Clock::get()?;
    let current_time = clock.unix_timestamp;

    let payment_escrow = &mut ctx.accounts.payment_escrow;
    payment_escrow.membership = membership.key();
    payment_escrow.member = ctx.accounts.member.key();
    payment_escrow.creator = ctx.accounts.creator.key();
    payment_escrow.escrow_balance = params.deposit_amount;
    payment_escrow.payment_amount = payment_amount;
    payment_escrow.payment_interval = params.payment_interval;
    payment_escrow.last_payment_time = current_time;
    payment_escrow.next_payment_time = current_time
        .checked_add(params.payment_interval)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    payment_escrow.payment_count = 0;
    payment_escrow.is_active = true;
    payment_escrow.bump = ctx.bumps.payment_escrow;

    msg!(
        "Escrow setup: {} USDC deposited, {} payments possible",
        params.deposit_amount,
        payment_escrow.remaining_payments()
    );

    Ok(())
}
