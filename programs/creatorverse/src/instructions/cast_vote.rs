use anchor_lang::prelude::*;
use crate::{
    state::{Membership, GovernanceConfig, Proposal, Vote, VoteChoice, ProposalStatus},
    constants::*,
    error::ErrorCode,
};

/// Cast a vote on a proposal
/// Voting power determined by membership tier (Bronze: 1x, Silver: 3x, Gold: 5x)
#[derive(Accounts)]
pub struct CastVote<'info> {
    /// CHECK: Creator's wallet for PDA derivation
    pub creator: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [GOVERNANCE_SEED.as_bytes(), creator.key().as_ref()],
        bump = governance_config.bump
    )]
    pub governance_config: Account<'info, GovernanceConfig>,

    #[account(
        mut,
        seeds = [
            PROPOSAL_SEED.as_bytes(),
            creator.key().as_ref(),
            &proposal.proposal_id.to_le_bytes()
        ],
        bump = proposal.bump,
        constraint = proposal.creator == creator.key() @ ErrorCode::InvalidProposal
    )]
    pub proposal: Account<'info, Proposal>,

    #[account(
        seeds = [
            MEMBERSHIP_SEED.as_bytes(),
            creator.key().as_ref(),
            voter.key().as_ref(),
        ],
        bump = voter_membership.bump,
        constraint = voter_membership.is_active @ ErrorCode::MembershipNotActive
    )]
    pub voter_membership: Account<'info, Membership>,

    #[account(
        init,
        payer = voter,
        space = Vote::LEN,
        seeds = [
            VOTE_SEED.as_bytes(),
            proposal.key().as_ref(),
            voter.key().as_ref()
        ],
        bump
    )]
    pub vote: Account<'info, Vote>,

    #[account(mut)]
    pub voter: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct CastVoteParams {
    pub vote_choice: VoteChoice,
}

pub fn handler(
    ctx: Context<CastVote>,
    params: CastVoteParams,
) -> Result<()> {
    let proposal = &mut ctx.accounts.proposal;
    let voter_membership = &ctx.accounts.voter_membership;
    let clock = Clock::get()?;
    let current_time = clock.unix_timestamp;

    // Validate voting is active
    require!(
        proposal.is_active(current_time),
        ErrorCode::VotingNotActive
    );

    // Validate membership is valid and not expired
    require!(
        voter_membership.is_valid(current_time),
        ErrorCode::MembershipExpired
    );

    // Get voting power based on membership tier
    let voting_power = voter_membership.voting_power();

    // Create vote record
    let vote = &mut ctx.accounts.vote;
    vote.proposal = proposal.key();
    vote.membership = voter_membership.key();
    vote.voter = ctx.accounts.voter.key();
    vote.vote_choice = params.vote_choice;
    vote.voting_power = voting_power;
    vote.voted_at = current_time;
    vote.bump = ctx.bumps.vote;

    // Update proposal tallies
    match params.vote_choice {
        VoteChoice::For => {
            proposal.votes_for = proposal.votes_for
                .checked_add(voting_power)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
        }
        VoteChoice::Against => {
            proposal.votes_against = proposal.votes_against
                .checked_add(voting_power)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
        }
        VoteChoice::Abstain => {
            proposal.votes_abstain = proposal.votes_abstain
                .checked_add(voting_power)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
        }
    }

    // Update vote count and total voting power
    proposal.voter_count = proposal.voter_count
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    proposal.total_voting_power = proposal.total_voting_power
        .checked_add(voting_power)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    // Update governance stats
    let governance_config = &mut ctx.accounts.governance_config;
    governance_config.total_votes_cast = governance_config.total_votes_cast
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    msg!(
        "Vote cast: {} voted {} on proposal #{} with {} power (tier: {})",
        ctx.accounts.voter.key(),
        params.vote_choice.as_str(),
        proposal.proposal_id,
        voting_power,
        voter_membership.tier.as_str()
    );

    Ok(())
}
