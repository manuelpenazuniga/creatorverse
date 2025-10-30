use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};
use crate::{
    state::{Membership, PaymentEscrow},
    constants::*,
    error::ErrorCode,
};

/// Top up escrow with additional USDC to extend subscription
/// Member can add more funds to continue automatic payments
#[derive(Accounts)]
pub struct TopUpEscrow<'info> {
    #[account(
        seeds = [
            MEMBERSHIP_SEED.as_bytes(),
            payment_escrow.creator.as_ref(),
            member.key().as_ref(),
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
        constraint = payment_escrow.member == member.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub payment_escrow: Account<'info, PaymentEscrow>,

    /// Escrow's USDC token account
    #[account(
        mut,
        constraint = escrow_usdc_account.owner == payment_escrow.key() @ ErrorCode::InvalidEscrowAccount
    )]
    pub escrow_usdc_account: Account<'info, TokenAccount>,

    /// Member's USDC token account (source of top-up)
    #[account(
        mut,
        constraint = member_usdc_account.owner == member.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub member_usdc_account: Account<'info, TokenAccount>,

    #[account(mut)]
    pub member: Signer<'info>,

    pub token_program: Program<'info, Token>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct TopUpEscrowParams {
    pub topup_amount: u64,
}

pub fn handler(
    ctx: Context<TopUpEscrow>,
    params: TopUpEscrowParams,
) -> Result<()> {
    require!(
        params.topup_amount > 0,
        ErrorCode::InvalidPrice
    );

    // Transfer USDC from member to escrow
    let transfer_topup = Transfer {
        from: ctx.accounts.member_usdc_account.to_account_info(),
        to: ctx.accounts.escrow_usdc_account.to_account_info(),
        authority: ctx.accounts.member.to_account_info(),
    };
    let cpi_ctx = CpiContext::new(
        ctx.accounts.token_program.to_account_info(),
        transfer_topup,
    );
    token::transfer(cpi_ctx, params.topup_amount)?;

    // Update escrow balance
    let payment_escrow = &mut ctx.accounts.payment_escrow;
    payment_escrow.escrow_balance = payment_escrow.escrow_balance
        .checked_add(params.topup_amount)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    // Reactivate escrow if it was deactivated due to insufficient balance
    if !payment_escrow.is_active && payment_escrow.has_sufficient_balance() {
        payment_escrow.is_active = true;
        msg!("Escrow reactivated");
    }

    msg!(
        "Escrow topped up with {} USDC. New balance: {}. Remaining payments: {}",
        params.topup_amount,
        payment_escrow.escrow_balance,
        payment_escrow.remaining_payments()
    );

    Ok(())
}
