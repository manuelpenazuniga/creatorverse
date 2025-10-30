use anchor_lang::prelude::*;
use crate::{
    state::{Content, Membership},
    constants::*,
    error::ErrorCode,
};

/// Access gated content (checks membership tier and validity)
/// This is a read-only check that increments view count
#[derive(Accounts)]
#[instruction(content_id: u64)]
pub struct AccessContent<'info> {
    #[account(
        mut,
        seeds = [
            CONTENT_SEED.as_bytes(),
            content.creator.as_ref(),
            &content_id.to_le_bytes()
        ],
        bump = content.bump,
        constraint = content.is_published @ ErrorCode::ContentNotAvailable
    )]
    pub content: Account<'info, Content>,

    #[account(
        seeds = [
            MEMBERSHIP_SEED.as_bytes(),
            content.creator.as_ref(),
            member.key().as_ref(),
            &[membership.tier as u8]
        ],
        bump = membership.bump,
        constraint = membership.member == member.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub membership: Account<'info, Membership>,

    pub member: Signer<'info>,
}

pub fn handler(ctx: Context<AccessContent>) -> Result<()> {
    let content = &ctx.accounts.content;
    let membership = &ctx.accounts.membership;
    let clock = Clock::get()?;
    let current_time = clock.unix_timestamp;

    // Check if membership is valid
    require!(
        membership.is_valid(current_time),
        ErrorCode::MembershipExpired
    );

    // Check if member's tier can access this content
    require!(
        membership.can_access_content(&content.required_tier, current_time),
        ErrorCode::InsufficientTierLevel
    );

    // Increment view count
    let content = &mut ctx.accounts.content;
    content.view_count = content.view_count
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    msg!(
        "Content '{}' accessed by member {} (tier: {})",
        content.title,
        ctx.accounts.member.key(),
        membership.tier.as_str()
    );

    Ok(())
}
