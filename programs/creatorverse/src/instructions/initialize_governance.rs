use anchor_lang::prelude::*;
use crate::{
    state::{CreatorProfile, GovernanceConfig},
    constants::*,
    error::ErrorCode,
};

/// Initialize governance for a creator's community
/// This sets up voting parameters and enables governance
#[derive(Accounts)]
pub struct InitializeGovernance<'info> {
    #[account(
        seeds = [CREATOR_SEED.as_bytes(), creator.key().as_ref()],
        bump = creator_profile.bump,
        constraint = creator_profile.creator == creator.key() @ ErrorCode::UnauthorizedCreator
    )]
    pub creator_profile: Account<'info, CreatorProfile>,

    #[account(
        init,
        payer = creator,
        space = GovernanceConfig::LEN,
        seeds = [GOVERNANCE_SEED.as_bytes(), creator.key().as_ref()],
        bump
    )]
    pub governance_config: Account<'info, GovernanceConfig>,

    #[account(mut)]
    pub creator: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct InitializeGovernanceParams {
    pub min_voting_period: Option<i64>,    // Override default (3 days)
    pub max_voting_period: Option<i64>,    // Override default (14 days)
    pub default_quorum: Option<u8>,        // Override default (10%)
    pub min_proposer_power: Option<u64>,   // Override default (5 = Gold)
}

pub fn handler(
    ctx: Context<InitializeGovernance>,
    params: InitializeGovernanceParams,
) -> Result<()> {
    let (default_min, default_max, default_quorum, default_proposer) =
        GovernanceConfig::default_config();

    let governance_config = &mut ctx.accounts.governance_config;
    governance_config.creator = ctx.accounts.creator.key();
    governance_config.min_voting_period = params.min_voting_period.unwrap_or(default_min);
    governance_config.max_voting_period = params.max_voting_period.unwrap_or(default_max);
    governance_config.default_quorum = params.default_quorum.unwrap_or(default_quorum);
    governance_config.min_proposer_power = params.min_proposer_power.unwrap_or(default_proposer);
    governance_config.total_proposals = 0;
    governance_config.active_proposals = 0;
    governance_config.total_votes_cast = 0;
    governance_config.enabled = true;
    governance_config.bump = ctx.bumps.governance_config;

    // Validate periods
    require!(
        governance_config.min_voting_period > 0
            && governance_config.min_voting_period <= governance_config.max_voting_period,
        ErrorCode::InvalidVotingPeriod
    );

    // Validate quorum
    require!(
        governance_config.default_quorum > 0 && governance_config.default_quorum <= 100,
        ErrorCode::InvalidQuorum
    );

    msg!(
        "Governance initialized for creator {} with {}-{} day voting period, {}% quorum",
        ctx.accounts.creator.key(),
        governance_config.min_voting_period / 86400,
        governance_config.max_voting_period / 86400,
        governance_config.default_quorum
    );

    Ok(())
}
