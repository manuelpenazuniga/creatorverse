use anchor_lang::prelude::*;
use crate::{
    state::{CreatorProfile, Membership, GovernanceConfig, Proposal, ProposalCategory, ProposalStatus},
    constants::*,
    error::ErrorCode,
};

/// Create a new governance proposal
/// Requires valid membership with sufficient voting power
#[derive(Accounts)]
#[instruction(proposal_id: u64)]
pub struct CreateProposal<'info> {
    #[account(
        seeds = [CREATOR_SEED.as_bytes(), creator.key().as_ref()],
        bump = creator_profile.bump
    )]
    pub creator_profile: Account<'info, CreatorProfile>,

    /// CHECK: Creator's wallet for PDA derivation
    pub creator: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [GOVERNANCE_SEED.as_bytes(), creator.key().as_ref()],
        bump = governance_config.bump,
        constraint = governance_config.enabled @ ErrorCode::GovernanceNotEnabled
    )]
    pub governance_config: Account<'info, GovernanceConfig>,

    #[account(
        seeds = [
            MEMBERSHIP_SEED.as_bytes(),
            creator.key().as_ref(),
            proposer.key().as_ref(),
        ],
        bump = proposer_membership.bump,
        constraint = proposer_membership.is_active @ ErrorCode::MembershipNotActive
    )]
    pub proposer_membership: Account<'info, Membership>,

    #[account(
        init,
        payer = proposer,
        space = Proposal::LEN,
        seeds = [
            PROPOSAL_SEED.as_bytes(),
            creator.key().as_ref(),
            &proposal_id.to_le_bytes()
        ],
        bump
    )]
    pub proposal: Account<'info, Proposal>,

    #[account(mut)]
    pub proposer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct CreateProposalParams {
    pub proposal_id: u64,
    pub title: String,
    pub description: String,
    pub category: ProposalCategory,
    pub voting_period: i64,        // Duration in seconds
    pub quorum_percentage: Option<u8>,  // Override default
}

pub fn handler(
    ctx: Context<CreateProposal>,
    params: CreateProposalParams,
) -> Result<()> {
    let governance_config = &ctx.accounts.governance_config;
    let proposer_membership = &ctx.accounts.proposer_membership;
    let clock = Clock::get()?;
    let current_time = clock.unix_timestamp;

    // Validate proposer has sufficient voting power
    require!(
        proposer_membership.is_valid(current_time),
        ErrorCode::MembershipExpired
    );

    let proposer_power = proposer_membership.voting_power();
    require!(
        proposer_power >= governance_config.min_proposer_power,
        ErrorCode::InsufficientVotingPower
    );

    // Validate strings
    require!(
        params.title.len() <= MAX_TITLE_LENGTH,
        ErrorCode::StringTooLong
    );
    require!(
        params.description.len() <= 500,
        ErrorCode::StringTooLong
    );

    // Validate voting period
    require!(
        params.voting_period >= governance_config.min_voting_period
            && params.voting_period <= governance_config.max_voting_period,
        ErrorCode::InvalidVotingPeriod
    );

    // Set quorum
    let quorum = params.quorum_percentage.unwrap_or(governance_config.default_quorum);
    require!(
        quorum > 0 && quorum <= 100,
        ErrorCode::InvalidQuorum
    );

    // Initialize proposal
    let proposal = &mut ctx.accounts.proposal;
    proposal.creator = ctx.accounts.creator.key();
    proposal.proposer = ctx.accounts.proposer.key();
    proposal.proposal_id = params.proposal_id;
    proposal.title = params.title.clone();
    proposal.description = params.description;
    proposal.category = params.category;
    proposal.created_at = current_time;
    proposal.voting_start = current_time; // Start immediately
    proposal.voting_end = current_time
        .checked_add(params.voting_period)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    proposal.quorum_percentage = quorum;
    proposal.status = ProposalStatus::Active;
    proposal.votes_for = 0;
    proposal.votes_against = 0;
    proposal.votes_abstain = 0;
    proposal.voter_count = 0;
    proposal.total_voting_power = 0;
    proposal.execution_payload = None;
    proposal.executed = false;
    proposal.executed_at = None;
    proposal.bump = ctx.bumps.proposal;

    // Update governance stats
    let governance_config = &mut ctx.accounts.governance_config;
    governance_config.total_proposals = governance_config.total_proposals
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    governance_config.active_proposals = governance_config.active_proposals
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    msg!(
        "Proposal created: '{}' by {} (category: {}, voting ends: {})",
        params.title,
        ctx.accounts.proposer.key(),
        params.category.as_str(),
        proposal.voting_end
    );

    Ok(())
}
