use anchor_lang::prelude::*;
use crate::{
    state::{CreatorProfile, GovernanceConfig, Proposal, ProposalStatus},
    constants::*,
    error::ErrorCode,
};

/// Finalize a proposal after voting period ends
/// Determines if proposal passed or failed based on votes and quorum
/// Can be called by anyone (permissionless)
#[derive(Accounts)]
pub struct FinalizeProposal<'info> {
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
        constraint = proposal.status == ProposalStatus::Active @ ErrorCode::ProposalNotActive
    )]
    pub proposal: Account<'info, Proposal>,
}

pub fn handler(ctx: Context<FinalizeProposal>) -> Result<()> {
    let proposal = &mut ctx.accounts.proposal;
    let creator_profile = &ctx.accounts.creator_profile;
    let clock = Clock::get()?;
    let current_time = clock.unix_timestamp;

    // Validate voting period has ended
    require!(
        proposal.has_ended(current_time),
        ErrorCode::VotingStillActive
    );

    // Calculate total possible voting power from all active memberships
    // For simplicity, using total membership count * average voting power
    // In production, you'd track this more precisely
    let total_possible_power = (creator_profile.bronze_count * 1)
        + (creator_profile.silver_count * 3)
        + (creator_profile.gold_count * 5);

    // Check if quorum was reached
    let quorum_reached = proposal.reached_quorum(total_possible_power);

    // Determine if proposal passed
    let passed = proposal.has_passed();

    // Set final status
    if quorum_reached && passed {
        proposal.status = ProposalStatus::Succeeded;
        msg!("Proposal #{} succeeded!", proposal.proposal_id);
    } else if !quorum_reached {
        proposal.status = ProposalStatus::Defeated;
        msg!(
            "Proposal #{} defeated: quorum not reached ({}/{})",
            proposal.proposal_id,
            proposal.total_voting_power,
            total_possible_power
        );
    } else {
        proposal.status = ProposalStatus::Defeated;
        msg!(
            "Proposal #{} defeated: more votes against ({} vs {})",
            proposal.proposal_id,
            proposal.votes_against,
            proposal.votes_for
        );
    }

    // Update active proposals count
    let governance_config = &mut ctx.accounts.governance_config;
    governance_config.active_proposals = governance_config.active_proposals
        .checked_sub(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    // Log final results
    let (for_pct, against_pct, abstain_pct) = proposal.vote_percentages();
    msg!(
        "Final results - For: {}% ({} votes), Against: {}% ({} votes), Abstain: {}% ({} votes)",
        for_pct,
        proposal.votes_for,
        against_pct,
        proposal.votes_against,
        abstain_pct,
        proposal.votes_abstain
    );

    Ok(())
}
