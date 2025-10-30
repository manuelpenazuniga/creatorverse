# Creatorverse Data Model & Smart Contracts Documentation

## Overview

This document provides a comprehensive guide to the Creatorverse smart contract system, including data models, instructions, and implementation details.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                       Platform Layer                        │
│  - Global configuration                                     │
│  - Fee management                                          │
│  - Platform statistics                                     │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                      Creator Layer                          │
│  - Creator profiles                                         │
│  - Pricing configuration                                    │
│  - Content management                                       │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    Membership Layer                         │
│  - NFT-based memberships (Bronze/Silver/Gold)              │
│  - Access control                                           │
│  - Voting power                                            │
└─────────────────────────────────────────────────────────────┘
```

## Data Models

### 1. Platform (`state/platform.rs`)

**Purpose**: Global platform configuration and statistics

**Account Structure**:
```rust
pub struct Platform {
    pub authority: Pubkey,           // Platform admin
    pub platform_fee_bps: u16,       // Fee in basis points (500 = 5%)
    pub treasury: Pubkey,            // Fee recipient
    pub total_creators: u64,         // Total creators registered
    pub total_memberships: u64,      // Total memberships minted
    pub bump: u8,                    // PDA bump seed
}
```

**PDA Derivation**: `[b"platform"]`

**Size**: 91 bytes

**Key Functions**:
- One-time initialization by platform authority
- Fee configuration (max 10%)
- Global statistics tracking

---

### 2. CreatorProfile (`state/creator_profile.rs`)

**Purpose**: Store creator settings, pricing, and statistics

**Account Structure**:
```rust
pub struct CreatorProfile {
    pub creator: Pubkey,             // Creator's wallet
    pub name: String,                // Display name (max 32 chars)
    pub metadata_uri: String,        // Profile metadata (max 200 chars)
    pub treasury: Pubkey,            // Payment destination

    // Pricing (USDC with 6 decimals)
    pub bronze_price: u64,
    pub silver_price: u64,
    pub gold_price: u64,

    // Durations (seconds)
    pub bronze_duration: i64,
    pub silver_duration: i64,
    pub gold_duration: i64,

    // Statistics
    pub bronze_count: u64,
    pub silver_count: u64,
    pub gold_count: u64,
    pub total_revenue: u64,

    pub is_active: bool,
    pub bump: u8,
}
```

**PDA Derivation**: `[b"creator", creator_pubkey]`

**Size**: 394 bytes

**Key Functions**:
- Set tier pricing and durations
- Track membership counts per tier
- Revenue tracking
- Profile activation/deactivation

**Example Pricing**:
- Bronze: 10 USDC/month (10,000,000 lamports)
- Silver: 25 USDC/month (25,000,000 lamports)
- Gold: 50 USDC/month (50,000,000 lamports)

---

### 3. MembershipTier (`state/membership.rs`)

**Purpose**: Enum representing membership levels

**Definition**:
```rust
pub enum MembershipTier {
    Bronze,  // Basic access, 1x voting power
    Silver,  // Enhanced access, 3x voting power
    Gold,    // Full access, 5x voting power
}
```

**Voting Power Multipliers**:
| Tier   | Voting Power | Content Access |
|--------|--------------|----------------|
| Bronze | 1x           | Bronze only    |
| Silver | 3x           | Bronze, Silver |
| Gold   | 5x           | All tiers      |

**Access Control Logic**:
```rust
pub fn can_access(&self, required_tier: &MembershipTier) -> bool {
    match (self, required_tier) {
        (Gold, _) => true,                    // Gold can access everything
        (Silver, Bronze | Silver) => true,    // Silver can access Bronze & Silver
        (Bronze, Bronze) => true,             // Bronze can only access Bronze
        _ => false,
    }
}
```

---

### 4. Membership (`state/membership.rs`)

**Purpose**: NFT-based membership with expiry and tier information

**Account Structure**:
```rust
pub struct Membership {
    pub creator: Pubkey,             // Creator this membership is for
    pub member: Pubkey,              // Member who owns this
    pub tier: MembershipTier,        // Bronze/Silver/Gold
    pub mint: Pubkey,                // NFT mint address

    pub start_time: i64,             // Unix timestamp
    pub expiry_time: i64,            // Unix timestamp
    pub is_active: bool,             // Active status

    pub amount_paid: u64,            // USDC paid (6 decimals)
    pub metadata_uri: String,        // NFT metadata (max 200 chars)
    pub renewal_count: u32,          // Number of renewals
    pub bump: u8,
}
```

**PDA Derivation**: `[b"membership", creator_pubkey, member_pubkey, &[tier_u8]]`

**Size**: 339 bytes

**Key Functions**:
```rust
// Check if membership is valid
pub fn is_valid(&self, current_time: i64) -> bool {
    self.is_active && current_time < self.expiry_time
}

// Get voting power
pub fn voting_power(&self) -> u64 {
    if self.is_active {
        self.tier.voting_power()
    } else {
        0
    }
}

// Check content access
pub fn can_access_content(
    &self,
    required_tier: &MembershipTier,
    current_time: i64
) -> bool {
    self.is_valid(current_time) && self.tier.can_access(required_tier)
}
```

**Membership Lifecycle**:
1. **Mint**: Create NFT + membership PDA
2. **Active**: Valid until expiry_time
3. **Expired**: Current time > expiry_time
4. **Renewed**: Expiry extended, renewal_count++
5. **Inactive**: is_active = false (cancelled)

---

### 5. Content (`state/content.rs`)

**Purpose**: Gated content with tier requirements

**Account Structure**:
```rust
pub struct Content {
    pub creator: Pubkey,             // Content owner
    pub title: String,               // Title (max 64 chars)
    pub content_uri: String,         // IPFS/Arweave URI (max 200 chars)
    pub required_tier: MembershipTier, // Minimum tier needed

    pub created_at: i64,             // Unix timestamp
    pub is_published: bool,          // Visibility
    pub view_count: u64,             // Access count
    pub content_type: String,        // "video", "article", etc. (max 32 chars)
    pub bump: u8,
}
```

**PDA Derivation**: `[b"content", creator_pubkey, &content_id.to_le_bytes()]`

**Size**: 367 bytes

**Content Types**:
- `"video"`: Video content
- `"article"`: Written articles
- `"image"`: Image galleries
- `"audio"`: Podcasts, music
- `"stream"`: Live streams
- `"file"`: Downloadable files

---

## Instructions

### 1. Initialize Platform (`instructions/initialize_platform.rs`)

**Purpose**: One-time platform setup

**Accounts**:
```rust
pub struct InitializePlatform<'info> {
    #[account(init, payer = authority, space = Platform::LEN)]
    pub platform: Account<'info, Platform>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub treasury: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}
```

**Parameters**:
- `platform_fee_bps`: u16 (max 1000 = 10%)

**Validation**:
- Fee must be ≤ 10%
- Can only be called once

**Example Usage**:
```typescript
await program.methods
  .initializePlatform(500)  // 5% platform fee
  .accounts({
    platform: platformPda,
    authority: authority.publicKey,
    treasury: treasuryPubkey,
    systemProgram: SystemProgram.programId,
  })
  .rpc();
```

---

### 2. Create Creator Profile (`instructions/create_creator_profile.rs`)

**Purpose**: Register as a creator with pricing

**Accounts**:
```rust
pub struct CreateCreatorProfile<'info> {
    #[account(mut)]
    pub platform: Account<'info, Platform>,

    #[account(init, payer = creator, space = CreatorProfile::LEN)]
    pub creator_profile: Account<'info, CreatorProfile>,

    #[account(mut)]
    pub creator: Signer<'info>,

    pub treasury: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}
```

**Parameters**:
```rust
pub struct CreateCreatorProfileParams {
    pub name: String,              // Max 32 chars
    pub metadata_uri: String,      // Max 200 chars
    pub bronze_price: u64,         // USDC (6 decimals)
    pub silver_price: u64,
    pub gold_price: u64,
    pub bronze_duration: i64,      // Seconds (min 1 day, max 365 days)
    pub silver_duration: i64,
    pub gold_duration: i64,
}
```

**Validation**:
- Name ≤ 32 characters
- Metadata URI ≤ 200 characters
- All prices > 0
- Durations between 1 day and 365 days

**Example Usage**:
```typescript
const ONE_MONTH = 30 * 24 * 60 * 60;

await program.methods
  .createCreatorProfile({
    name: "Alice Creator",
    metadataUri: "https://arweave.net/...",
    bronzePrice: new BN(10_000_000),  // 10 USDC
    silverPrice: new BN(25_000_000),  // 25 USDC
    goldPrice: new BN(50_000_000),    // 50 USDC
    bronzeDuration: new BN(ONE_MONTH),
    silverDuration: new BN(ONE_MONTH),
    goldDuration: new BN(ONE_MONTH),
  })
  .accounts({
    platform: platformPda,
    creatorProfile: creatorProfilePda,
    creator: creator.publicKey,
    treasury: creatorTreasury,
    systemProgram: SystemProgram.programId,
  })
  .rpc();
```

---

### 3. Mint Membership (`instructions/mint_membership.rs`)

**Purpose**: Create membership NFT for a user

**Accounts**:
```rust
pub struct MintMembership<'info> {
    #[account(mut)]
    pub platform: Account<'info, Platform>,

    #[account(mut)]
    pub creator_profile: Account<'info, CreatorProfile>,

    pub creator: AccountInfo<'info>,

    #[account(init, payer = member, space = Membership::LEN)]
    pub membership: Account<'info, Membership>,

    #[account(init, payer = member)]
    pub mint: Account<'info, Mint>,

    #[account(init_if_needed, payer = member)]
    pub member_token_account: Account<'info, TokenAccount>,

    #[account(mut)]
    pub member: Signer<'info>,

    // Programs
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}
```

**Parameters**:
```rust
pub struct MintMembershipParams {
    pub tier: MembershipTier,
    pub metadata_uri: String,      // Max 200 chars
}
```

**Process**:
1. Validate creator profile is active
2. Get price and duration for tier
3. Calculate expiry time
4. Initialize membership PDA
5. Mint NFT (1 token, 0 decimals)
6. Transfer NFT to member
7. Update statistics

**Example Usage**:
```typescript
await program.methods
  .mintMembership({
    tier: { gold: {} },
    metadataUri: "https://arweave.net/gold-metadata.json",
  })
  .accounts({
    platform: platformPda,
    creatorProfile: creatorProfilePda,
    creator: creatorPubkey,
    membership: membershipPda,
    mint: mintKeypair.publicKey,
    memberTokenAccount: ata,
    member: member.publicKey,
    tokenProgram: TOKEN_PROGRAM_ID,
    associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
    rent: SYSVAR_RENT_PUBKEY,
  })
  .signers([mintKeypair])
  .rpc();
```

---

### 4. Renew Membership (`instructions/renew_membership.rs`)

**Purpose**: Extend membership expiry date

**Accounts**:
```rust
pub struct RenewMembership<'info> {
    pub creator_profile: Account<'info, CreatorProfile>,
    pub creator: AccountInfo<'info>,

    #[account(mut)]
    pub membership: Account<'info, Membership>,

    pub member: Signer<'info>,
}
```

**Process**:
1. Check creator profile is active
2. Get duration for membership tier
3. If membership is valid: extend from current expiry
4. If expired: extend from current time
5. Set is_active = true
6. Increment renewal_count

**Example Usage**:
```typescript
await program.methods
  .renewMembership()
  .accounts({
    creatorProfile: creatorProfilePda,
    creator: creatorPubkey,
    membership: membershipPda,
    member: member.publicKey,
  })
  .rpc();
```

---

### 5. Create Content (`instructions/create_content.rs`)

**Purpose**: Create gated content with tier requirement

**Accounts**:
```rust
pub struct CreateContent<'info> {
    pub creator_profile: Account<'info, CreatorProfile>,

    #[account(init, payer = creator, space = Content::LEN)]
    pub content: Account<'info, Content>,

    #[account(mut)]
    pub creator: Signer<'info>,

    pub system_program: Program<'info, System>,
}
```

**Parameters**:
```rust
pub struct CreateContentParams {
    pub content_id: u64,
    pub title: String,             // Max 64 chars
    pub content_uri: String,       // Max 200 chars
    pub required_tier: MembershipTier,
    pub content_type: String,      // Max 32 chars
    pub is_published: bool,
}
```

**Validation**:
- Creator owns the profile
- Profile is active
- String lengths within limits

**Example Usage**:
```typescript
await program.methods
  .createContent({
    contentId: new BN(1),
    title: "Exclusive Tutorial: Advanced Solana",
    contentUri: "https://arweave.net/video-content",
    requiredTier: { gold: {} },
    contentType: "video",
    isPublished: true,
  })
  .accounts({
    creatorProfile: creatorProfilePda,
    content: contentPda,
    creator: creator.publicKey,
    systemProgram: SystemProgram.programId,
  })
  .rpc();
```

---

### 6. Access Content (`instructions/access_content.rs`)

**Purpose**: Verify membership and grant content access

**Accounts**:
```rust
pub struct AccessContent<'info> {
    #[account(mut)]
    pub content: Account<'info, Content>,

    pub membership: Account<'info, Membership>,

    pub member: Signer<'info>,
}
```

**Parameters**:
- `content_id`: u64

**Validation**:
1. Content is published
2. Membership is valid (not expired)
3. Member owns the membership
4. Membership tier can access content tier
5. Increment view_count

**Example Usage**:
```typescript
try {
  await program.methods
    .accessContent(new BN(1))
    .accounts({
      content: contentPda,
      membership: membershipPda,
      member: member.publicKey,
    })
    .rpc();

  // Access granted, fetch content URI
  const content = await program.account.content.fetch(contentPda);
  const contentUrl = content.contentUri;
  // Fetch and display content
} catch (error) {
  // Handle access denied (expired, insufficient tier, etc.)
}
```

---

## Utility Functions (`instructions/utils.rs`)

### get_voting_power
```rust
pub fn get_voting_power(membership: &Membership, current_time: i64) -> Result<u64>
```
Returns voting power for governance (0 if expired)

### check_content_access
```rust
pub fn check_content_access(
    membership: &Membership,
    required_tier: MembershipTier,
    current_time: i64,
) -> Result<bool>
```
Checks if membership can access specific tier content

### get_remaining_time
```rust
pub fn get_remaining_time(membership: &Membership, current_time: i64) -> Result<i64>
```
Returns seconds until expiry

### needs_renewal
```rust
pub fn needs_renewal(membership: &Membership, current_time: i64) -> bool
```
Returns true if expiring within 7 days

---

## Error Codes (`error.rs`)

| Code | Error | Description |
|------|-------|-------------|
| 6000 | PlatformFeeTooHigh | Fee exceeds 10% |
| 6001 | UnauthorizedPlatformAuthority | Only platform admin |
| 6002 | UnauthorizedCreator | Only creator can perform |
| 6003 | MembershipExpired | Membership has expired |
| 6004 | MembershipNotActive | Membership is inactive |
| 6005 | InsufficientTierLevel | Tier too low for content |
| 6006 | InvalidMembershipTier | Invalid tier specified |
| 6007 | InvalidMembershipDuration | Duration out of range |
| 6008 | InvalidPrice | Price must be > 0 |
| 6009 | CreatorProfileInactive | Creator profile disabled |
| 6010 | StringTooLong | String exceeds max length |
| 6011 | ContentNotAvailable | Content not found/published |
| 6012 | ArithmeticOverflow | Math operation overflow |
| 6013 | InvalidTimestamp | Invalid timestamp |
| 6014 | MembershipAlreadyExists | Duplicate membership |
| 6015 | PaymentAmountMismatch | Wrong payment amount |

---

## Constants (`constants.rs`)

```rust
// PDA seeds
pub const PLATFORM_SEED: &str = "platform";
pub const CREATOR_SEED: &str = "creator";
pub const MEMBERSHIP_SEED: &str = "membership";
pub const CONTENT_SEED: &str = "content";

// Platform limits
pub const MAX_PLATFORM_FEE_BPS: u16 = 1000;  // 10%
pub const BPS_DENOMINATOR: u64 = 10000;      // 100%

// Duration limits
pub const MIN_MEMBERSHIP_DURATION: i64 = 86400;      // 1 day
pub const MAX_MEMBERSHIP_DURATION: i64 = 31536000;   // 365 days

// String limits
pub const MAX_NAME_LENGTH: usize = 32;
pub const MAX_URI_LENGTH: usize = 200;
pub const MAX_TITLE_LENGTH: usize = 64;
pub const MAX_CONTENT_TYPE_LENGTH: usize = 32;
```

---

## Recommended Implementation Order

### Phase 1: Core Infrastructure
1. **Deploy contracts to Devnet**
   ```bash
   anchor build
   anchor deploy --provider.cluster devnet
   ```

2. **Initialize Platform**
   ```typescript
   await initializePlatform(authority, treasuryPubkey, 500);
   ```

3. **Test Creator Registration**
   ```typescript
   await createCreatorProfile(creator, profileParams);
   ```

### Phase 2: Membership System
4. **Implement Membership Minting**
   - Create mint keypairs
   - Mint NFTs for all tiers
   - Test expiry logic

5. **Test Access Control**
   - Create content for each tier
   - Verify Bronze can't access Silver/Gold
   - Verify Silver can access Bronze
   - Verify Gold can access all

6. **Implement Renewals**
   - Test renewal before expiry
   - Test renewal after expiry
   - Verify renewal_count increments

### Phase 3: Content Management
7. **Content Creation Flow**
   - Upload content to IPFS/Arweave
   - Create content PDAs
   - Link to tier requirements

8. **Content Access Flow**
   - Verify membership on access
   - Increment view counts
   - Handle expired memberships

### Phase 4: Integration
9. **Frontend Integration** (Next section)
10. **Payment Integration** (Next section)
11. **Governance Integration** (Next section)

---

## Testing Strategy

### Unit Tests
Test individual instructions in isolation:

```typescript
describe("Membership Minting", () => {
  it("Mints Bronze membership", async () => {
    // Test logic
  });

  it("Mints Silver membership", async () => {
    // Test logic
  });

  it("Fails for inactive creator", async () => {
    // Error case
  });
});
```

### Integration Tests
Test full user flows:

```typescript
describe("Full Member Journey", () => {
  it("Register → Mint → Access → Renew", async () => {
    // Complete flow
  });
});
```

### Security Tests
Test access control and edge cases:

```typescript
describe("Security", () => {
  it("Prevents unauthorized content access", async () => {
    // Security test
  });

  it("Handles expired memberships", async () => {
    // Expiry test
  });
});
```

---

## Next Steps

With the data model and smart contracts complete, you can now proceed to:

1. **Section 2**: USDC Payment Logic (split payments, subscriptions)
2. **Section 3**: Governance Engine (proposals, voting)
3. **Section 4**: Frontend Development (Next.js/React)
4. **Section 5**: Testing & Deployment Scripts
5. **Section 6**: Security Audit & UX Recommendations

---

## Additional Resources

- **Anchor Documentation**: https://www.anchor-lang.com/
- **Solana Cookbook**: https://solanacookbook.com/
- **SPL Token Guide**: https://spl.solana.com/token
- **Metaplex Integration**: See `METAPLEX_INTEGRATION.md`
