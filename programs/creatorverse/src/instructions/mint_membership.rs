use anchor_lang::prelude::*;
use anchor_spl::{
    token::{self, Mint, Token, TokenAccount, MintTo},
    associated_token::AssociatedToken,
};
use crate::{
    state::{Platform, CreatorProfile, Membership, MembershipTier},
    constants::*,
    error::ErrorCode,
};

/// Mint a membership NFT for a user
/// This creates an SPL token (NFT) and the membership PDA
#[derive(Accounts)]
pub struct MintMembership<'info> {
    #[account(
        mut,
        seeds = [PLATFORM_SEED.as_bytes()],
        bump = platform.bump
    )]
    pub platform: Account<'info, Platform>,

    #[account(
        mut,
        seeds = [CREATOR_SEED.as_bytes(), creator.key().as_ref()],
        bump = creator_profile.bump,
        constraint = creator_profile.is_active @ ErrorCode::CreatorProfileInactive
    )]
    pub creator_profile: Account<'info, CreatorProfile>,

    /// Creator's wallet (not signer, just for PDA derivation)
    /// CHECK: This is used as a seed for PDA derivation
    pub creator: AccountInfo<'info>,

    #[account(
        init,
        payer = member,
        space = Membership::LEN,
        seeds = [
            MEMBERSHIP_SEED.as_bytes(),
            creator.key().as_ref(),
            member.key().as_ref(),
        ],
        bump
    )]
    pub membership: Account<'info, Membership>,

    /// The NFT mint (will be created)
    #[account(
        init,
        payer = member,
        mint::decimals = 0,
        mint::authority = membership,
        mint::freeze_authority = membership,
    )]
    pub mint: Account<'info, Mint>,

    /// Member's token account to receive the NFT
    #[account(
        init_if_needed,
        payer = member,
        associated_token::mint = mint,
        associated_token::authority = member,
    )]
    pub member_token_account: Account<'info, TokenAccount>,

    #[account(mut)]
    pub member: Signer<'info>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct MintMembershipParams {
    pub tier: MembershipTier,
    pub metadata_uri: String,
}

pub fn handler(
    ctx: Context<MintMembership>,
    params: MintMembershipParams,
) -> Result<()> {
    let creator_profile = &ctx.accounts.creator_profile;
    let clock = Clock::get()?;
    let current_time = clock.unix_timestamp;

    // Validate metadata URI length
    require!(
        params.metadata_uri.len() <= MAX_URI_LENGTH,
        ErrorCode::StringTooLong
    );

    // Get price and duration based on tier
    let (price, duration) = match params.tier {
        MembershipTier::Bronze => (
            creator_profile.bronze_price,
            creator_profile.bronze_duration,
        ),
        MembershipTier::Silver => (
            creator_profile.silver_price,
            creator_profile.silver_duration,
        ),
        MembershipTier::Gold => (
            creator_profile.gold_price,
            creator_profile.gold_duration,
        ),
    };

    // Calculate expiry time
    let expiry_time = current_time
        .checked_add(duration)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    // Initialize membership account
    let membership = &mut ctx.accounts.membership;
    membership.creator = ctx.accounts.creator.key();
    membership.member = ctx.accounts.member.key();
    membership.tier = params.tier;
    membership.mint = ctx.accounts.mint.key();
    membership.start_time = current_time;
    membership.expiry_time = expiry_time;
    membership.is_active = true;
    membership.amount_paid = price;
    membership.metadata_uri = params.metadata_uri;
    membership.renewal_count = 0;
    membership.bump = ctx.bumps.membership;

    // Mint NFT to member
    let seeds = &[
        MEMBERSHIP_SEED.as_bytes(),
        ctx.accounts.creator.key().as_ref(),
        ctx.accounts.member.key().as_ref(),
        &[ctx.bumps.membership],
    ];
    let signer = &[&seeds[..]];

    let cpi_ctx = CpiContext::new_with_signer(
        ctx.accounts.token_program.to_account_info(),
        MintTo {
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.member_token_account.to_account_info(),
            authority: membership.to_account_info(),
        },
        signer,
    );
    token::mint_to(cpi_ctx, 1)?;

    // Update creator profile stats
    let creator_profile = &mut ctx.accounts.creator_profile;
    match params.tier {
        MembershipTier::Bronze => {
            creator_profile.bronze_count = creator_profile.bronze_count
                .checked_add(1)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
        }
        MembershipTier::Silver => {
            creator_profile.silver_count = creator_profile.silver_count
                .checked_add(1)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
        }
        MembershipTier::Gold => {
            creator_profile.gold_count = creator_profile.gold_count
                .checked_add(1)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
        }
    }

    // Update platform stats
    let platform = &mut ctx.accounts.platform;
    platform.total_memberships = platform.total_memberships
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    msg!(
        "Membership minted: {} tier for creator {} by member {}",
        params.tier.as_str(),
        ctx.accounts.creator.key(),
        ctx.accounts.member.key()
    );

    Ok(())
}
