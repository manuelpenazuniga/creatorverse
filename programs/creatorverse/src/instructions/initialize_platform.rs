use anchor_lang::prelude::*;
use crate::{state::Platform, constants::*, error::ErrorCode};

/// Initialize the platform (one-time setup)
/// Only the platform authority can call this
#[derive(Accounts)]
pub struct InitializePlatform<'info> {
    #[account(
        init,
        payer = authority,
        space = Platform::LEN,
        seeds = [PLATFORM_SEED.as_bytes()],
        bump
    )]
    pub platform: Account<'info, Platform>,

    #[account(mut)]
    pub authority: Signer<'info>,

    /// Treasury account to receive platform fees
    /// CHECK: This is just a pubkey for receiving SOL/tokens
    pub treasury: AccountInfo<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<InitializePlatform>,
    platform_fee_bps: u16,
) -> Result<()> {
    require!(
        platform_fee_bps <= MAX_PLATFORM_FEE_BPS,
        ErrorCode::PlatformFeeTooHigh
    );

    let platform = &mut ctx.accounts.platform;
    platform.authority = ctx.accounts.authority.key();
    platform.platform_fee_bps = platform_fee_bps;
    platform.treasury = ctx.accounts.treasury.key();
    platform.total_creators = 0;
    platform.total_memberships = 0;
    platform.bump = ctx.bumps.platform;

    msg!("Platform initialized with {}% fee", platform_fee_bps as f64 / 100.0);

    Ok(())
}
