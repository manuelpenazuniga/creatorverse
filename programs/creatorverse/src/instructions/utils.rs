use anchor_lang::prelude::*;
use crate::{
    state::{Membership, MembershipTier},
    error::ErrorCode,
};

/// Utility functions for tier checking and validation
/// These are helper functions that can be called from frontend or other instructions

/// Verify membership tier and return voting power
pub fn get_voting_power(membership: &Membership, current_time: i64) -> Result<u64> {
    require!(
        membership.is_valid(current_time),
        ErrorCode::MembershipExpired
    );
    Ok(membership.voting_power())
}

/// Check if a membership can access specific tier content
pub fn check_content_access(
    membership: &Membership,
    required_tier: MembershipTier,
    current_time: i64,
) -> Result<bool> {
    if !membership.is_valid(current_time) {
        return Err(ErrorCode::MembershipExpired.into());
    }
    Ok(membership.tier.can_access(&required_tier))
}

/// Calculate remaining membership time in seconds
pub fn get_remaining_time(membership: &Membership, current_time: i64) -> Result<i64> {
    require!(
        membership.is_valid(current_time),
        ErrorCode::MembershipExpired
    );
    Ok(membership.expiry_time - current_time)
}

/// Check if membership needs renewal (within 7 days of expiry)
pub fn needs_renewal(membership: &Membership, current_time: i64) -> bool {
    const RENEWAL_WINDOW: i64 = 7 * 24 * 60 * 60; // 7 days
    if !membership.is_active {
        return true;
    }
    let time_remaining = membership.expiry_time - current_time;
    time_remaining <= RENEWAL_WINDOW
}
