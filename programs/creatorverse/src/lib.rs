pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("2xNjUmx28dqBf3TawpxJBgaECsEHaDRkyVCgnNaQfdxQ");

#[program]
pub mod creatorverse {
    use super::*;

    /// Initialize the platform (one-time setup)
    pub fn initialize_platform(
        ctx: Context<InitializePlatform>,
        platform_fee_bps: u16,
    ) -> Result<()> {
        initialize_platform::handler(ctx, platform_fee_bps)
    }

    /// Create a creator profile
    pub fn create_creator_profile(
        ctx: Context<CreateCreatorProfile>,
        params: CreateCreatorProfileParams,
    ) -> Result<()> {
        create_creator_profile::handler(ctx, params)
    }

    /// Mint a membership NFT
    pub fn mint_membership(
        ctx: Context<MintMembership>,
        params: MintMembershipParams,
    ) -> Result<()> {
        mint_membership::handler(ctx, params)
    }

    /// Renew an existing membership
    pub fn renew_membership(ctx: Context<RenewMembership>) -> Result<()> {
        renew_membership::handler(ctx)
    }

    /// Create gated content
    pub fn create_content(
        ctx: Context<CreateContent>,
        params: CreateContentParams,
    ) -> Result<()> {
        create_content::handler(ctx, params)
    }

    /// Access gated content (verifies membership)
    pub fn access_content(
        ctx: Context<AccessContent>,
        _content_id: u64,
    ) -> Result<()> {
        access_content::handler(ctx)
    }

    /// Process USDC payment with automatic fee splitting
    pub fn process_payment(
        ctx: Context<ProcessPayment>,
        params: ProcessPaymentParams,
    ) -> Result<()> {
        process_payment::handler(ctx, params)
    }

    /// Setup escrow for recurring subscription payments
    pub fn setup_escrow(
        ctx: Context<SetupEscrow>,
        params: SetupEscrowParams,
    ) -> Result<()> {
        setup_escrow::handler(ctx, params)
    }

    /// Process periodic payment from escrow (permissionless crank)
    pub fn process_escrow_payment(
        ctx: Context<ProcessEscrowPayment>,
    ) -> Result<()> {
        process_escrow_payment::handler(ctx)
    }

    /// Top up escrow with additional USDC
    pub fn topup_escrow(
        ctx: Context<TopUpEscrow>,
        params: TopUpEscrowParams,
    ) -> Result<()> {
        topup_escrow::handler(ctx, params)
    }

    /// Refund remaining escrow balance to member
    pub fn refund_escrow(
        ctx: Context<RefundEscrow>,
    ) -> Result<()> {
        refund_escrow::handler(ctx)
    }

    /// Initialize governance for a creator
    pub fn initialize_governance(
        ctx: Context<InitializeGovernance>,
        params: InitializeGovernanceParams,
    ) -> Result<()> {
        initialize_governance::handler(ctx, params)
    }

    /// Create a new governance proposal
    pub fn create_proposal(
        ctx: Context<CreateProposal>,
        params: CreateProposalParams,
    ) -> Result<()> {
        create_proposal::handler(ctx, params)
    }

    /// Cast a vote on a proposal
    pub fn cast_vote(
        ctx: Context<CastVote>,
        params: CastVoteParams,
    ) -> Result<()> {
        cast_vote::handler(ctx, params)
    }

    /// Finalize proposal after voting ends (permissionless)
    pub fn finalize_proposal(
        ctx: Context<FinalizeProposal>,
    ) -> Result<()> {
        finalize_proposal::handler(ctx)
    }
}
