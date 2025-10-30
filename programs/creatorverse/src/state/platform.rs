use anchor_lang::prelude::*;

/// Platform configuration and global state
/// This account stores platform-wide settings like fee structure and authority
#[account]
pub struct Platform {
    /// Platform authority that can update settings
    pub authority: Pubkey,

    /// Platform fee basis points (e.g., 500 = 5%)
    pub platform_fee_bps: u16,

    /// Platform treasury to receive fees
    pub treasury: Pubkey,

    /// Total number of creators on platform
    pub total_creators: u64,

    /// Total number of memberships minted
    pub total_memberships: u64,

    /// Bump seed for PDA
    pub bump: u8,
}

impl Platform {
    /// Calculate space needed for Platform account
    /// 8 (discriminator) + 32 (authority) + 2 (fee_bps) + 32 (treasury) + 8 (total_creators) + 8 (total_memberships) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 2 + 32 + 8 + 8 + 1;
}
