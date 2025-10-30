use anchor_lang::prelude::*;
use crate::{
    state::{CreatorProfile, Content, MembershipTier},
    constants::*,
    error::ErrorCode,
};

/// Create gated content with tier requirements
#[derive(Accounts)]
#[instruction(content_id: u64)]
pub struct CreateContent<'info> {
    #[account(
        seeds = [CREATOR_SEED.as_bytes(), creator.key().as_ref()],
        bump = creator_profile.bump,
        constraint = creator_profile.is_active @ ErrorCode::CreatorProfileInactive,
        constraint = creator_profile.creator == creator.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub creator_profile: Account<'info, CreatorProfile>,

    #[account(
        init,
        payer = creator,
        space = Content::LEN,
        seeds = [
            CONTENT_SEED.as_bytes(),
            creator.key().as_ref(),
            &content_id.to_le_bytes()
        ],
        bump
    )]
    pub content: Account<'info, Content>,

    #[account(mut)]
    pub creator: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct CreateContentParams {
    pub content_id: u64,
    pub title: String,
    pub content_uri: String,
    pub required_tier: MembershipTier,
    pub content_type: String,
    pub is_published: bool,
}

pub fn handler(
    ctx: Context<CreateContent>,
    params: CreateContentParams,
) -> Result<()> {
    // Validation
    require!(
        params.title.len() <= MAX_TITLE_LENGTH,
        ErrorCode::StringTooLong
    );
    require!(
        params.content_uri.len() <= MAX_URI_LENGTH,
        ErrorCode::StringTooLong
    );
    require!(
        params.content_type.len() <= MAX_CONTENT_TYPE_LENGTH,
        ErrorCode::StringTooLong
    );

    let clock = Clock::get()?;
    let content = &mut ctx.accounts.content;

    content.creator = ctx.accounts.creator.key();
    content.title = params.title;
    content.content_uri = params.content_uri;
    content.required_tier = params.required_tier;
    content.created_at = clock.unix_timestamp;
    content.is_published = params.is_published;
    content.view_count = 0;
    content.content_type = params.content_type;
    content.bump = ctx.bumps.content;

    msg!(
        "Content created: '{}' (requires {} tier)",
        content.title,
        params.required_tier.as_str()
    );

    Ok(())
}
