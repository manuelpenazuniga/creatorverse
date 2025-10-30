use anchor_lang::prelude::*;
use crate::{state::{Platform, CreatorProfile}, constants::*, error::ErrorCode};

/// Create a creator profile with tier pricing and durations
#[derive(Accounts)]
pub struct CreateCreatorProfile<'info> {
    #[account(
        mut,
        seeds = [PLATFORM_SEED.as_bytes()],
        bump = platform.bump
    )]
    pub platform: Account<'info, Platform>,

    #[account(
        init,
        payer = creator,
        space = CreatorProfile::LEN,
        seeds = [CREATOR_SEED.as_bytes(), creator.key().as_ref()],
        bump
    )]
    pub creator_profile: Account<'info, CreatorProfile>,

    #[account(mut)]
    pub creator: Signer<'info>,

    /// Treasury account where creator receives payments
    /// CHECK: This is just a pubkey for receiving tokens
    pub treasury: AccountInfo<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct CreateCreatorProfileParams {
    pub name: String,
    pub metadata_uri: String,
    pub bronze_price: u64,
    pub silver_price: u64,
    pub gold_price: u64,
    pub bronze_duration: i64,
    pub silver_duration: i64,
    pub gold_duration: i64,
}

pub fn handler(
    ctx: Context<CreateCreatorProfile>,
    params: CreateCreatorProfileParams,
) -> Result<()> {
    // Validation
    require!(
        params.name.len() <= MAX_NAME_LENGTH,
        ErrorCode::StringTooLong
    );
    require!(
        params.metadata_uri.len() <= MAX_URI_LENGTH,
        ErrorCode::StringTooLong
    );
    require!(
        params.bronze_price > 0 && params.silver_price > 0 && params.gold_price > 0,
        ErrorCode::InvalidPrice
    );
    require!(
        params.bronze_duration >= MIN_MEMBERSHIP_DURATION && params.bronze_duration <= MAX_MEMBERSHIP_DURATION,
        ErrorCode::InvalidMembershipDuration
    );
    require!(
        params.silver_duration >= MIN_MEMBERSHIP_DURATION && params.silver_duration <= MAX_MEMBERSHIP_DURATION,
        ErrorCode::InvalidMembershipDuration
    );
    require!(
        params.gold_duration >= MIN_MEMBERSHIP_DURATION && params.gold_duration <= MAX_MEMBERSHIP_DURATION,
        ErrorCode::InvalidMembershipDuration
    );

    let creator_profile = &mut ctx.accounts.creator_profile;
    creator_profile.creator = ctx.accounts.creator.key();
    creator_profile.name = params.name;
    creator_profile.metadata_uri = params.metadata_uri;
    creator_profile.treasury = ctx.accounts.treasury.key();
    creator_profile.bronze_price = params.bronze_price;
    creator_profile.silver_price = params.silver_price;
    creator_profile.gold_price = params.gold_price;
    creator_profile.bronze_duration = params.bronze_duration;
    creator_profile.silver_duration = params.silver_duration;
    creator_profile.gold_duration = params.gold_duration;
    creator_profile.bronze_count = 0;
    creator_profile.silver_count = 0;
    creator_profile.gold_count = 0;
    creator_profile.total_revenue = 0;
    creator_profile.is_active = true;
    creator_profile.bump = ctx.bumps.creator_profile;

    // Update platform stats
    let platform = &mut ctx.accounts.platform;
    platform.total_creators = platform.total_creators
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    msg!("Creator profile created: {}", creator_profile.name);

    Ok(())
}
