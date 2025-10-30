use anchor_lang::prelude::*;
use super::MembershipTier;

/// Content item created by a creator with tier-based gating
#[account]
pub struct Content {
    /// Creator who owns this content
    pub creator: Pubkey,

    /// Title of the content
    pub title: String,

    /// Content URI (IPFS, Arweave, or encrypted storage)
    pub content_uri: String,

    /// Required membership tier to access this content
    pub required_tier: MembershipTier,

    /// When content was created
    pub created_at: i64,

    /// Whether content is published/visible
    pub is_published: bool,

    /// View count (incremented when accessed)
    pub view_count: u64,

    /// Content type identifier (e.g., "video", "article", "image")
    pub content_type: String,

    /// Bump seed for PDA
    pub bump: u8,
}

impl Content {
    /// Calculate space needed for Content account
    /// 8 (discriminator) + 32 (creator) + 4+64 (title) + 4+200 (content_uri)
    /// + 1 (required_tier) + 8 (created_at) + 1 (is_published) + 8 (view_count)
    /// + 4+32 (content_type) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 68 + 204 + 1 + 8 + 1 + 8 + 36 + 1;
}
