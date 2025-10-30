use anchor_lang::prelude::*;

/// Payment record for tracking individual transactions
/// This stores details of each payment made for memberships
#[account]
pub struct PaymentRecord {
    /// The membership this payment is for
    pub membership: Pubkey,

    /// The member who made the payment
    pub payer: Pubkey,

    /// The creator receiving payment
    pub creator: Pubkey,

    /// Total amount paid (in USDC, 6 decimals)
    pub total_amount: u64,

    /// Amount sent to creator (after platform fee)
    pub creator_amount: u64,

    /// Amount sent to platform treasury
    pub platform_amount: u64,

    /// Payment timestamp
    pub timestamp: i64,

    /// Payment type: Initial, Renewal, Upgrade
    pub payment_type: PaymentType,

    /// Transaction signature for reference
    pub tx_signature: String,

    /// Bump seed for PDA
    pub bump: u8,
}

impl PaymentRecord {
    /// Calculate space needed for PaymentRecord account
    /// 8 (discriminator) + 32 (membership) + 32 (payer) + 32 (creator)
    /// + 8 (total_amount) + 8 (creator_amount) + 8 (platform_amount)
    /// + 8 (timestamp) + 1 (payment_type) + 4+88 (tx_signature) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 32 + 32 + 8 + 8 + 8 + 8 + 1 + 92 + 1;
}

/// Type of payment being made
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum PaymentType {
    Initial,    // First-time membership purchase
    Renewal,    // Membership renewal
    Upgrade,    // Tier upgrade (Bronze -> Silver, etc.)
}

impl PaymentType {
    pub fn as_str(&self) -> &str {
        match self {
            PaymentType::Initial => "Initial",
            PaymentType::Renewal => "Renewal",
            PaymentType::Upgrade => "Upgrade",
        }
    }
}

/// Escrow account for holding subscription payments
/// Used for recurring/periodic payment models
#[account]
pub struct PaymentEscrow {
    /// The membership this escrow is for
    pub membership: Pubkey,

    /// Member who funds the escrow
    pub member: Pubkey,

    /// Creator receiving payments
    pub creator: Pubkey,

    /// USDC amount held in escrow
    pub escrow_balance: u64,

    /// Amount per payment period
    pub payment_amount: u64,

    /// Payment interval in seconds (e.g., 30 days)
    pub payment_interval: i64,

    /// Last payment timestamp
    pub last_payment_time: i64,

    /// Next scheduled payment time
    pub next_payment_time: i64,

    /// Number of payments made from this escrow
    pub payment_count: u32,

    /// Whether escrow is active
    pub is_active: bool,

    /// Bump seed for PDA
    pub bump: u8,
}

impl PaymentEscrow {
    /// Calculate space needed for PaymentEscrow account
    /// 8 (discriminator) + 32 (membership) + 32 (member) + 32 (creator)
    /// + 8 (escrow_balance) + 8 (payment_amount) + 8 (payment_interval)
    /// + 8 (last_payment_time) + 8 (next_payment_time) + 4 (payment_count)
    /// + 1 (is_active) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 32 + 32 + 8 + 8 + 8 + 8 + 8 + 4 + 1 + 1;

    /// Check if payment is due
    pub fn is_payment_due(&self, current_time: i64) -> bool {
        self.is_active && current_time >= self.next_payment_time
    }

    /// Check if escrow has sufficient balance
    pub fn has_sufficient_balance(&self) -> bool {
        self.escrow_balance >= self.payment_amount
    }

    /// Calculate remaining payments possible with current balance
    pub fn remaining_payments(&self) -> u32 {
        if self.payment_amount == 0 {
            return 0;
        }
        (self.escrow_balance / self.payment_amount) as u32
    }
}

/// Treasury account for platform fees
/// Tracks accumulated fees from all transactions
#[account]
pub struct PlatformTreasury {
    /// Platform authority
    pub authority: Pubkey,

    /// Total fees collected (in USDC)
    pub total_fees_collected: u64,

    /// Total fees withdrawn
    pub total_fees_withdrawn: u64,

    /// Current balance
    pub current_balance: u64,

    /// Number of transactions processed
    pub transaction_count: u64,

    /// Last withdrawal timestamp
    pub last_withdrawal_time: i64,

    /// Bump seed for PDA
    pub bump: u8,
}

impl PlatformTreasury {
    /// Calculate space needed for PlatformTreasury account
    /// 8 (discriminator) + 32 (authority) + 8 (total_fees_collected)
    /// + 8 (total_fees_withdrawn) + 8 (current_balance)
    /// + 8 (transaction_count) + 8 (last_withdrawal_time) + 1 (bump)
    pub const LEN: usize = 8 + 32 + 8 + 8 + 8 + 8 + 8 + 1;
}
