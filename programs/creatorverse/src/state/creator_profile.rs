use anchor_lang::prelude::*;

/// Creator profile containing their settings and statistics
#[account]
pub struct CreatorProfile {
    /// Creator's wallet address
    pub creator: Pubkey,

    /// Display name (max 32 bytes)
    pub name: String,

    /// Profile metadata URI (IPFS or Arweave link)
    pub metadata_uri: String,

    /// Creator's treasury to receive payments
    pub treasury: Pubkey,

    /// Pricing for each membership tier (in USDC, 6 decimals)
    pub bronze_price: u64,
    pub silver_price: u64,
    pub gold_price: u64,

    /// Membership durations in seconds (e.g., 30 days = 2592000)
    pub bronze_duration: i64,
    pub silver_duration: i64,
    pub gold_duration: i64,

    /// Total memberships minted by tier
    pub bronze_count: u64,
    pub silver_count: u64,
    pub gold_count: u64,

    /// Total revenue earned (in USDC, 6 decimals)
    pub total_revenue: u64,

    /// Whether creator profile is active
    pub is_active: bool,

    /// Bump seed for PDA
    pub bump: u8,
}

impl CreatorProfile {
    /// Calculate space needed for CreatorProfile account
    /// 8 (discriminator) + 32 (creator) + 4+32 (name) + 4+200 (metadata_uri) + 32 (treasury)
    /// + 8*3 (prices) + 8*3 (durations) + 8*3 (counts) + 8 (total_revenue) + 1 (is_active) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 36 + 204 + 32 + 24 + 24 + 24 + 8 + 1 + 1;
}
