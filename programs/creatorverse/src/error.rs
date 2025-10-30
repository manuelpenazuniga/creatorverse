use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Platform fee exceeds maximum allowed")]
    PlatformFeeTooHigh,

    #[msg("Unauthorized: only platform authority can perform this action")]
    UnauthorizedPlatformAuthority,

    #[msg("Unauthorized: only creator can perform this action")]
    UnauthorizedCreator,

    #[msg("Membership has expired")]
    MembershipExpired,

    #[msg("Membership is not active")]
    MembershipNotActive,

    #[msg("Insufficient tier level to access this content")]
    InsufficientTierLevel,

    #[msg("Invalid membership tier specified")]
    InvalidMembershipTier,

    #[msg("Membership duration out of valid range")]
    InvalidMembershipDuration,

    #[msg("Price must be greater than zero")]
    InvalidPrice,

    #[msg("Creator profile is not active")]
    CreatorProfileInactive,

    #[msg("String exceeds maximum length")]
    StringTooLong,

    #[msg("Content not found or not published")]
    ContentNotAvailable,

    #[msg("Arithmetic overflow occurred")]
    ArithmeticOverflow,

    #[msg("Invalid timestamp provided")]
    InvalidTimestamp,

    #[msg("Membership already exists for this user and creator")]
    MembershipAlreadyExists,

    #[msg("Payment amount does not match tier price")]
    PaymentAmountMismatch,

    #[msg("Invalid USDC mint address")]
    InvalidUsdcMint,

    #[msg("Invalid creator treasury account")]
    InvalidCreatorTreasury,

    #[msg("Invalid platform treasury account")]
    InvalidPlatformTreasury,

    #[msg("Insufficient escrow deposit amount")]
    InsufficientEscrowDeposit,

    #[msg("Escrow is not active")]
    EscrowNotActive,

    #[msg("Payment is not yet due")]
    PaymentNotDue,

    #[msg("Insufficient balance in escrow")]
    InsufficientEscrowBalance,

    #[msg("Invalid escrow account")]
    InvalidEscrowAccount,

    #[msg("Invalid escrow membership")]
    InvalidEscrowMembership,

    #[msg("Governance is not enabled for this creator")]
    GovernanceNotEnabled,

    #[msg("Insufficient voting power to create proposal")]
    InsufficientVotingPower,

    #[msg("Invalid voting period")]
    InvalidVotingPeriod,

    #[msg("Invalid quorum percentage")]
    InvalidQuorum,

    #[msg("Voting is not currently active")]
    VotingNotActive,

    #[msg("Voting is still active, cannot finalize")]
    VotingStillActive,

    #[msg("Proposal is not active")]
    ProposalNotActive,

    #[msg("Invalid proposal")]
    InvalidProposal,

    #[msg("Already voted on this proposal")]
    AlreadyVoted,
}
