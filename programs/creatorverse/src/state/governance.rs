use anchor_lang::prelude::*;

/// Governance proposal for creator community decisions
/// Members vote based on their NFT tier (Bronze: 1x, Silver: 3x, Gold: 5x)
#[account]
pub struct Proposal {
    /// The creator whose community is voting
    pub creator: Pubkey,

    /// Proposal creator (must be a member)
    pub proposer: Pubkey,

    /// Unique proposal ID for this creator
    pub proposal_id: u64,

    /// Title of the proposal (max 64 chars)
    pub title: String,

    /// Description/details (max 500 chars)
    pub description: String,

    /// Proposal category
    pub category: ProposalCategory,

    /// When proposal was created
    pub created_at: i64,

    /// Voting start time
    pub voting_start: i64,

    /// Voting end time
    pub voting_end: i64,

    /// Minimum quorum required (percentage, e.g., 10 = 10%)
    pub quorum_percentage: u8,

    /// Current proposal status
    pub status: ProposalStatus,

    /// Total votes FOR
    pub votes_for: u64,

    /// Total votes AGAINST
    pub votes_against: u64,

    /// Total votes ABSTAIN
    pub votes_abstain: u64,

    /// Total unique voters
    pub voter_count: u32,

    /// Total voting power that participated
    pub total_voting_power: u64,

    /// Execution payload (optional, for on-chain actions)
    pub execution_payload: Option<Vec<u8>>,

    /// Whether proposal has been executed
    pub executed: bool,

    /// Execution timestamp (if executed)
    pub executed_at: Option<i64>,

    /// Bump seed for PDA
    pub bump: u8,
}

impl Proposal {
    /// Calculate space needed for Proposal account
    /// 8 (discriminator) + 32 (creator) + 32 (proposer) + 8 (proposal_id)
    /// + 4+64 (title) + 4+500 (description) + 1 (category) + 8 (created_at)
    /// + 8 (voting_start) + 8 (voting_end) + 1 (quorum_percentage) + 1 (status)
    /// + 8 (votes_for) + 8 (votes_against) + 8 (votes_abstain) + 4 (voter_count)
    /// + 8 (total_voting_power) + 1+4+100 (execution_payload) + 1 (executed)
    /// + 1+8 (executed_at) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 32 + 8 + 68 + 504 + 1 + 8 + 8 + 8 + 1 + 1 + 8 + 8 + 8 + 4 + 8 + 105 + 1 + 9 + 1;

    /// Check if voting is currently active
    pub fn is_active(&self, current_time: i64) -> bool {
        self.status == ProposalStatus::Active
            && current_time >= self.voting_start
            && current_time < self.voting_end
    }

    /// Check if voting has ended
    pub fn has_ended(&self, current_time: i64) -> bool {
        current_time >= self.voting_end || self.status == ProposalStatus::Executed
    }

    /// Calculate if proposal passed
    pub fn has_passed(&self) -> bool {
        self.votes_for > self.votes_against
    }

    /// Calculate total votes cast
    pub fn total_votes(&self) -> u64 {
        self.votes_for
            .checked_add(self.votes_against)
            .and_then(|sum| sum.checked_add(self.votes_abstain))
            .unwrap_or(0)
    }

    /// Check if quorum was reached
    pub fn reached_quorum(&self, total_possible_voting_power: u64) -> bool {
        if total_possible_voting_power == 0 {
            return false;
        }
        let participation_percentage = (self.total_voting_power * 100) / total_possible_voting_power;
        participation_percentage >= self.quorum_percentage as u64
    }

    /// Get current vote tallies as percentages
    pub fn vote_percentages(&self) -> (u64, u64, u64) {
        let total = self.total_votes();
        if total == 0 {
            return (0, 0, 0);
        }
        let for_pct = (self.votes_for * 100) / total;
        let against_pct = (self.votes_against * 100) / total;
        let abstain_pct = (self.votes_abstain * 100) / total;
        (for_pct, against_pct, abstain_pct)
    }
}

/// Proposal category for organization
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum ProposalCategory {
    ContentPolicy,      // Content guidelines, moderation rules
    CommunityRules,     // Community standards, behavior rules
    PricingChange,      // Membership tier pricing
    PlatformUpgrade,    // Technical improvements
    TreasuryAllocation, // Fund distribution decisions
    General,            // General proposals
}

impl ProposalCategory {
    pub fn as_str(&self) -> &str {
        match self {
            ProposalCategory::ContentPolicy => "Content Policy",
            ProposalCategory::CommunityRules => "Community Rules",
            ProposalCategory::PricingChange => "Pricing Change",
            ProposalCategory::PlatformUpgrade => "Platform Upgrade",
            ProposalCategory::TreasuryAllocation => "Treasury Allocation",
            ProposalCategory::General => "General",
        }
    }
}

/// Proposal status
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum ProposalStatus {
    Draft,      // Created but not yet active
    Active,     // Currently accepting votes
    Succeeded,  // Passed and ready for execution
    Defeated,   // Did not pass
    Executed,   // Successfully executed
    Cancelled,  // Cancelled by proposer
}

impl ProposalStatus {
    pub fn as_str(&self) -> &str {
        match self {
            ProposalStatus::Draft => "Draft",
            ProposalStatus::Active => "Active",
            ProposalStatus::Succeeded => "Succeeded",
            ProposalStatus::Defeated => "Defeated",
            ProposalStatus::Executed => "Executed",
            ProposalStatus::Cancelled => "Cancelled",
        }
    }
}

/// Individual vote record
/// Tracks each member's vote on a proposal
#[account]
pub struct Vote {
    /// The proposal being voted on
    pub proposal: Pubkey,

    /// The voter's membership
    pub membership: Pubkey,

    /// The voter
    pub voter: Pubkey,

    /// Vote choice
    pub vote_choice: VoteChoice,

    /// Voting power used (based on tier at time of vote)
    pub voting_power: u64,

    /// When the vote was cast
    pub voted_at: i64,

    /// Bump seed for PDA
    pub bump: u8,
}

impl Vote {
    /// Calculate space needed for Vote account
    /// 8 (discriminator) + 32 (proposal) + 32 (membership) + 32 (voter)
    /// + 1 (vote_choice) + 8 (voting_power) + 8 (voted_at) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 32 + 32 + 1 + 8 + 8 + 1;
}

/// Vote choice options
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum VoteChoice {
    For,      // Vote in favor
    Against,  // Vote against
    Abstain,  // Abstain from voting
}

impl VoteChoice {
    pub fn as_str(&self) -> &str {
        match self {
            VoteChoice::For => "For",
            VoteChoice::Against => "Against",
            VoteChoice::Abstain => "Abstain",
        }
    }
}

/// Governance configuration for a creator
/// Stores voting parameters and statistics
#[account]
pub struct GovernanceConfig {
    /// The creator this config belongs to
    pub creator: Pubkey,

    /// Minimum voting period in seconds (default: 3 days)
    pub min_voting_period: i64,

    /// Maximum voting period in seconds (default: 14 days)
    pub max_voting_period: i64,

    /// Default quorum percentage (default: 10%)
    pub default_quorum: u8,

    /// Minimum voting power to create proposal (default: Gold tier = 5)
    pub min_proposer_power: u64,

    /// Total proposals created
    pub total_proposals: u64,

    /// Active proposals count
    pub active_proposals: u32,

    /// Total votes cast across all proposals
    pub total_votes_cast: u64,

    /// Whether governance is enabled
    pub enabled: bool,

    /// Bump seed for PDA
    pub bump: u8,
}

impl GovernanceConfig {
    /// Calculate space needed for GovernanceConfig account
    /// 8 (discriminator) + 32 (creator) + 8 (min_voting_period) + 8 (max_voting_period)
    /// + 1 (default_quorum) + 8 (min_proposer_power) + 8 (total_proposals)
    /// + 4 (active_proposals) + 8 (total_votes_cast) + 1 (enabled) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 8 + 8 + 1 + 8 + 8 + 4 + 8 + 1 + 1;

    /// Default configuration values
    pub fn default_config() -> (i64, i64, u8, u64) {
        const THREE_DAYS: i64 = 3 * 24 * 60 * 60;
        const FOURTEEN_DAYS: i64 = 14 * 24 * 60 * 60;
        const DEFAULT_QUORUM: u8 = 10; // 10%
        const MIN_PROPOSER_POWER: u64 = 5; // Gold tier

        (THREE_DAYS, FOURTEEN_DAYS, DEFAULT_QUORUM, MIN_PROPOSER_POWER)
    }
}
