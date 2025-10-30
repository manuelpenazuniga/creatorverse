use anchor_lang::prelude::*;
use crate::{
    state::{CreatorProfile, Membership},
    constants::*,
    error::ErrorCode,
};

/// Renew an existing membership (extend expiry date)
#[derive(Accounts)]
pub struct RenewMembership<'info> {
    #[account(
        seeds = [CREATOR_SEED.as_bytes(), creator.key().as_ref()],
        bump = creator_profile.bump,
        constraint = creator_profile.is_active @ ErrorCode::CreatorProfileInactive
    )]
    pub creator_profile: Account<'info, CreatorProfile>,

    /// CHECK: This is used as a seed for PDA derivation
    pub creator: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [
            MEMBERSHIP_SEED.as_bytes(),
            creator.key().as_ref(),
            member.key().as_ref(),
            &[membership.tier as u8]
        ],
        bump = membership.bump,
        constraint = membership.member == member.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub membership: Account<'info, Membership>,

    pub member: Signer<'info>,
}

pub fn handler(ctx: Context<RenewMembership>) -> Result<()> {
    let membership = &mut ctx.accounts.membership;
    let creator_profile = &ctx.accounts.creator_profile;
    let clock = Clock::get()?;
    let current_time = clock.unix_timestamp;

    // Get duration based on tier
    let duration = match membership.tier {
        crate::state::MembershipTier::Bronze => creator_profile.bronze_duration,
        crate::state::MembershipTier::Silver => creator_profile.silver_duration,
        crate::state::MembershipTier::Gold => creator_profile.gold_duration,
    };

    // Calculate new expiry time
    // If membership is still valid, extend from current expiry
    // If expired, extend from current time
    let base_time = if membership.is_valid(current_time) {
        membership.expiry_time
    } else {
        current_time
    };

    let new_expiry_time = base_time
        .checked_add(duration)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    membership.expiry_time = new_expiry_time;
    membership.is_active = true;
    membership.renewal_count = membership.renewal_count
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    msg!(
        "Membership renewed: {} tier, new expiry: {}",
        membership.tier.as_str(),
        new_expiry_time
    );

    Ok(())
}
