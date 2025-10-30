use anchor_lang::prelude::*;

/// Membership tier enum representing Bronze, Silver, Gold levels
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum MembershipTier {
    Bronze,
    Silver,
    Gold,
}

impl MembershipTier {
    /// Get voting power multiplier for governance
    /// Bronze: 1x, Silver: 3x, Gold: 5x
    pub fn voting_power(&self) -> u64 {
        match self {
            MembershipTier::Bronze => 1,
            MembershipTier::Silver => 3,
            MembershipTier::Gold => 5,
        }
    }

    /// Check if tier has access to specific content level
    pub fn can_access(&self, required_tier: &MembershipTier) -> bool {
        match (self, required_tier) {
            (MembershipTier::Gold, _) => true,
            (MembershipTier::Silver, MembershipTier::Bronze) => true,
            (MembershipTier::Silver, MembershipTier::Silver) => true,
            (MembershipTier::Bronze, MembershipTier::Bronze) => true,
            _ => false,
        }
    }

    /// Get tier name as string
    pub fn as_str(&self) -> &str {
        match self {
            MembershipTier::Bronze => "Bronze",
            MembershipTier::Silver => "Silver",
            MembershipTier::Gold => "Gold",
        }
    }
}

/// Membership NFT account representing user's subscription to a creator
/// This is the core PDA that gates content access and voting power
#[account]
pub struct Membership {
    /// The creator this membership belongs to
    pub creator: Pubkey,

    /// The member/subscriber who owns this NFT
    pub member: Pubkey,

    /// Membership tier (Bronze, Silver, Gold)
    pub tier: MembershipTier,

    /// NFT mint address (SPL Token)
    pub mint: Pubkey,

    /// When the membership was purchased (Unix timestamp)
    pub start_time: i64,

    /// When the membership expires (Unix timestamp)
    pub expiry_time: i64,

    /// Whether membership is currently active
    pub is_active: bool,

    /// Total amount paid for this membership (in USDC)
    pub amount_paid: u64,

    /// Metadata URI for this specific NFT (links to JSON with image, traits, etc.)
    pub metadata_uri: String,

    /// Number of times membership has been renewed
    pub renewal_count: u32,

    /// Bump seed for PDA
    pub bump: u8,
}

impl Membership {
    /// Calculate space needed for Membership account
    /// 8 (discriminator) + 32 (creator) + 32 (member) + 1 (tier) + 32 (mint)
    /// + 8 (start_time) + 8 (expiry_time) + 1 (is_active) + 8 (amount_paid)
    /// + 4+200 (metadata_uri) + 4 (renewal_count) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 32 + 1 + 32 + 8 + 8 + 1 + 8 + 204 + 4 + 1;

    /// Check if membership is currently valid (not expired)
    pub fn is_valid(&self, current_time: i64) -> bool {
        self.is_active && current_time < self.expiry_time
    }

    /// Get voting power based on tier
    pub fn voting_power(&self) -> u64 {
        if self.is_active {
            self.tier.voting_power()
        } else {
            0
        }
    }

    /// Check if this membership can access content of given tier
    pub fn can_access_content(&self, required_tier: &MembershipTier, current_time: i64) -> bool {
        self.is_valid(current_time) && self.tier.can_access(required_tier)
    }
}
