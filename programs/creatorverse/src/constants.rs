use anchor_lang::prelude::*;

/// Seed constants for PDA derivation
#[constant]
pub const PLATFORM_SEED: &str = "platform";

#[constant]
pub const CREATOR_SEED: &str = "creator";

#[constant]
pub const MEMBERSHIP_SEED: &str = "membership";

#[constant]
pub const CONTENT_SEED: &str = "content";

#[constant]
pub const PAYMENT_SEED: &str = "payment";

#[constant]
pub const ESCROW_SEED: &str = "escrow";

#[constant]
pub const TREASURY_SEED: &str = "treasury";

#[constant]
pub const GOVERNANCE_SEED: &str = "governance";

#[constant]
pub const PROPOSAL_SEED: &str = "proposal";

#[constant]
pub const VOTE_SEED: &str = "vote";

/// Platform configuration constants
/// Maximum platform fee: 10% (1000 basis points)
pub const MAX_PLATFORM_FEE_BPS: u16 = 1000;

/// Basis points denominator (10000 = 100%)
pub const BPS_DENOMINATOR: u64 = 10000;

/// Minimum membership duration: 1 day in seconds
pub const MIN_MEMBERSHIP_DURATION: i64 = 86400;

/// Maximum membership duration: 365 days in seconds
pub const MAX_MEMBERSHIP_DURATION: i64 = 31536000;

/// String length limits
pub const MAX_NAME_LENGTH: usize = 32;
pub const MAX_URI_LENGTH: usize = 200;
pub const MAX_TITLE_LENGTH: usize = 64;
pub const MAX_CONTENT_TYPE_LENGTH: usize = 32;
