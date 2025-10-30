use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer, CloseAccount};
use crate::{
    state::{Membership, PaymentEscrow},
    constants::*,
    error::ErrorCode,
};

/// Refund remaining escrow balance to member and close escrow account
/// Only the member who created the escrow can call this
#[derive(Accounts)]
pub struct RefundEscrow<'info> {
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
        constraint = payment_escrow.member == member.key() @ ErrorCode::UnauthorizedCreator,
        close = member  // Return rent to member
    )]
    pub payment_escrow: Account<'info, PaymentEscrow>,

    /// Escrow's USDC token account
    #[account(
        mut,
        constraint = escrow_usdc_account.owner == payment_escrow.key() @ ErrorCode::InvalidEscrowAccount
    )]
    pub escrow_usdc_account: Account<'info, TokenAccount>,

    /// Member's USDC token account (receives refund)
    #[account(
        mut,
        constraint = member_usdc_account.owner == member.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub member_usdc_account: Account<'info, TokenAccount>,

    #[account(mut)]
    pub member: Signer<'info>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<RefundEscrow>) -> Result<()> {
    let payment_escrow = &ctx.accounts.payment_escrow;
    let remaining_balance = ctx.accounts.escrow_usdc_account.amount;

    // Only refund if there's a balance
    if remaining_balance > 0 {
        // Create signer seeds for escrow PDA
        let membership_key = ctx.accounts.membership.key();
        let seeds = &[
            ESCROW_SEED.as_bytes(),
            membership_key.as_ref(),
            &[payment_escrow.bump],
        ];
        let signer = &[&seeds[..]];

        // Transfer remaining balance back to member
        let transfer_refund = Transfer {
            from: ctx.accounts.escrow_usdc_account.to_account_info(),
            to: ctx.accounts.member_usdc_account.to_account_info(),
            authority: payment_escrow.to_account_info(),
        };
        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            transfer_refund,
            signer,
        );
        token::transfer(cpi_ctx, remaining_balance)?;

        msg!("Refunded {} USDC to member", remaining_balance);
    }

    // Close the escrow token account
    let close_escrow_account = CloseAccount {
        account: ctx.accounts.escrow_usdc_account.to_account_info(),
        destination: ctx.accounts.member.to_account_info(),
        authority: payment_escrow.to_account_info(),
    };

    let membership_key = ctx.accounts.membership.key();
    let seeds = &[
        ESCROW_SEED.as_bytes(),
        membership_key.as_ref(),
        &[payment_escrow.bump],
    ];
    let signer = &[&seeds[..]];

    let cpi_ctx_close = CpiContext::new_with_signer(
        ctx.accounts.token_program.to_account_info(),
        close_escrow_account,
        signer,
    );
    token::close_account(cpi_ctx_close)?;

    msg!("Escrow closed and refunded");

    Ok(())
}
