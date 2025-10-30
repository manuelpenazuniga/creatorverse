# USDC Payment Logic - Complete Guide

## Overview

This document provides comprehensive documentation for the USDC payment system in Creatorverse, including smart contract instructions, frontend integration examples, and usage patterns.

## Architecture

### Payment Flow Diagram

```
Member (USDC) → Process Payment → Split:
                                    ├─→ Creator (95%)
                                    └─→ Platform (5%)

Member (USDC) → Setup Escrow → Recurring:
                                  ├─→ Auto-payment every N days
                                  ├─→ Creator receives payment
                                  └─→ Membership auto-renews
```

### Account Types

#### 1. PaymentRecord
Tracks individual payment transactions
- Stores amount splits (total, creator, platform)
- Records payment type (Initial, Renewal, Upgrade)
- Maintains transaction history

#### 2. PaymentEscrow
Manages recurring subscription payments
- Holds member's USDC for automatic payments
- Processes payments on schedule (permissionless crank)
- Auto-renews membership when payment processes

#### 3. PlatformTreasury
Accumulates platform fees (future enhancement)
- Tracks total fees collected
- Manages withdrawals
- Statistics and reporting

## Smart Contract Instructions

### 1. Process Payment (`process_payment`)

**Purpose**: One-time USDC payment with automatic fee splitting

**Parameters**:
```rust
pub struct ProcessPaymentParams {
    pub payment_id: u64,              // Unique payment identifier
    pub payment_type: PaymentType,    // Initial/Renewal/Upgrade
    pub expected_amount: u64,         // For validation (in USDC lamports)
}
```

**Accounts Required**:
- Platform (PDA)
- Creator Profile (PDA)
- Membership (PDA)
- Payment Record (PDA, created)
- Member's USDC account (source)
- Creator's USDC account (destination)
- Platform's USDC account (fee destination)
- USDC mint

**Flow**:
1. Validates payment amount matches membership tier price
2. Calculates platform fee (e.g., 5%)
3. Transfers (price - fee) to creator
4. Transfers fee to platform treasury
5. Creates payment record
6. Updates creator's total_revenue

**Frontend Integration**:
```typescript
import { BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddress, TOKEN_PROGRAM_ID } from "@solana/spl-token";

async function processPayment(
  program: Program,
  member: Keypair,
  creatorPubkey: PublicKey,
  membership: PublicKey,
  tierPrice: BN,
  paymentType: "initial" | "renewal" | "upgrade"
) {
  // Derive PDAs
  const [platformPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("platform")],
    program.programId
  );

  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
    program.programId
  );

  // Generate unique payment ID
  const paymentId = new BN(Date.now());

  const [paymentRecordPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("payment"),
      membership.toBuffer(),
      paymentId.toArrayLike(Buffer, "le", 8)
    ],
    program.programId
  );

  // Get platform and creator profile data
  const platform = await program.account.platform.fetch(platformPda);
  const creatorProfile = await program.account.creatorProfile.fetch(creatorProfilePda);

  // USDC mint (Devnet: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
  // Mainnet: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
  const usdcMint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

  // Get token accounts
  const memberUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    member.publicKey
  );

  const creatorUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    creatorProfile.treasury
  );

  const platformUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    platform.treasury
  );

  // Process payment
  const tx = await program.methods
    .processPayment({
      paymentId: paymentId,
      paymentType: { [paymentType]: {} },
      expectedAmount: tierPrice,
    })
    .accounts({
      platform: platformPda,
      creatorProfile: creatorProfilePda,
      creator: creatorPubkey,
      membership: membership,
      paymentRecord: paymentRecordPda,
      memberUsdcAccount: memberUsdcAccount,
      creatorUsdcAccount: creatorUsdcAccount,
      platformUsdcAccount: platformUsdcAccount,
      usdcMint: usdcMint,
      member: member.publicKey,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .signers([member])
    .rpc();

  console.log("Payment processed:", tx);
  return { tx, paymentRecordPda };
}

// Example usage
const tierPrice = new BN(50_000_000); // 50 USDC (6 decimals)
await processPayment(
  program,
  memberKeypair,
  creatorPubkey,
  membershipPda,
  tierPrice,
  "initial"
);
```

---

### 2. Setup Escrow (`setup_escrow`)

**Purpose**: Create escrow for recurring subscription payments

**Parameters**:
```rust
pub struct SetupEscrowParams {
    pub deposit_amount: u64,      // Initial USDC deposit (must cover >= 1 payment)
    pub payment_interval: i64,    // Seconds between payments (e.g., 30 days)
}
```

**Accounts Required**:
- Creator Profile (PDA)
- Membership (PDA)
- Payment Escrow (PDA, created)
- Escrow USDC account (created)
- Member's USDC account (source)
- USDC mint

**Flow**:
1. Validates deposit covers at least one payment
2. Creates escrow PDA and token account
3. Transfers USDC from member to escrow
4. Calculates first payment schedule
5. Sets next_payment_time

**Frontend Integration**:
```typescript
async function setupEscrow(
  program: Program,
  member: Keypair,
  creatorPubkey: PublicKey,
  membership: PublicKey,
  depositAmount: BN,        // e.g., 150 USDC for 3 months
  paymentInterval: BN       // e.g., 30 days in seconds
) {
  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
    program.programId
  );

  const [escrowPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("escrow"), membership.toBuffer()],
    program.programId
  );

  const usdcMint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

  // Create escrow token account
  const escrowUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    escrowPda,
    true  // allowOwnerOffCurve
  );

  const memberUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    member.publicKey
  );

  const tx = await program.methods
    .setupEscrow({
      depositAmount: depositAmount,
      paymentInterval: paymentInterval,
    })
    .accounts({
      creatorProfile: creatorProfilePda,
      creator: creatorPubkey,
      membership: membership,
      paymentEscrow: escrowPda,
      escrowUsdcAccount: escrowUsdcAccount,
      memberUsdcAccount: memberUsdcAccount,
      usdcMint: usdcMint,
      member: member.publicKey,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .signers([member])
    .rpc();

  console.log("Escrow setup:", tx);
  return { tx, escrowPda, escrowUsdcAccount };
}

// Example: Setup 3-month subscription
const THIRTY_DAYS = new BN(30 * 24 * 60 * 60);
const depositAmount = new BN(150_000_000); // 150 USDC (3 months * 50 USDC)

await setupEscrow(
  program,
  memberKeypair,
  creatorPubkey,
  membershipPda,
  depositAmount,
  THIRTY_DAYS
);
```

---

### 3. Process Escrow Payment (`process_escrow_payment`)

**Purpose**: Automatically process scheduled payment from escrow (permissionless crank)

**No Parameters** (reads from escrow state)

**Accounts Required**:
- Platform (PDA)
- Creator Profile (PDA)
- Membership (PDA)
- Payment Escrow (PDA)
- Escrow USDC account
- Creator's USDC account
- Platform's USDC account

**Flow**:
1. Checks if payment is due (current_time >= next_payment_time)
2. Validates escrow has sufficient balance
3. Calculates fee split
4. Transfers to creator and platform from escrow
5. Updates escrow balance and next payment time
6. Extends membership expiry
7. Increments renewal count
8. Deactivates escrow if insufficient balance remains

**Permissionless Crank**:
Anyone can call this instruction when payment is due. This enables automation services (bots) to process payments on behalf of users.

**Frontend Integration**:
```typescript
async function processEscrowPayment(
  program: Program,
  memberPubkey: PublicKey,
  creatorPubkey: PublicKey,
  membership: PublicKey
) {
  const [platformPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("platform")],
    program.programId
  );

  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
    program.programId
  );

  const [escrowPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("escrow"), membership.toBuffer()],
    program.programId
  );

  // Get accounts
  const platform = await program.account.platform.fetch(platformPda);
  const creatorProfile = await program.account.creatorProfile.fetch(creatorProfilePda);
  const escrow = await program.account.paymentEscrow.fetch(escrowPda);

  const usdcMint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

  const escrowUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    escrowPda,
    true
  );

  const creatorUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    creatorProfile.treasury
  );

  const platformUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    platform.treasury
  );

  // Check if payment is due
  const currentTime = Math.floor(Date.now() / 1000);
  if (currentTime < escrow.nextPaymentTime.toNumber()) {
    throw new Error("Payment not yet due");
  }

  const tx = await program.methods
    .processEscrowPayment()
    .accounts({
      platform: platformPda,
      creatorProfile: creatorProfilePda,
      creator: creatorPubkey,
      membership: membership,
      paymentEscrow: escrowPda,
      escrowUsdcAccount: escrowUsdcAccount,
      creatorUsdcAccount: creatorUsdcAccount,
      platformUsdcAccount: platformUsdcAccount,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();

  console.log("Escrow payment processed:", tx);
  return tx;
}
```

**Automated Crank Bot Example**:
```typescript
// Bot that monitors and processes escrow payments
async function escrowCrankBot(program: Program) {
  // Query all active escrows
  const escrows = await program.account.paymentEscrow.all([
    {
      memcmp: {
        offset: 8 + 32 + 32 + 32 + 8 + 8 + 8 + 8 + 8 + 4, // is_active offset
        bytes: bs58.encode([1]), // true
      },
    },
  ]);

  const currentTime = Math.floor(Date.now() / 1000);

  for (const escrow of escrows) {
    const nextPayment = escrow.account.nextPaymentTime.toNumber();

    if (currentTime >= nextPayment) {
      try {
        await processEscrowPayment(
          program,
          escrow.account.member,
          escrow.account.creator,
          escrow.account.membership
        );
        console.log(`Processed payment for escrow: ${escrow.publicKey}`);
      } catch (error) {
        console.error(`Failed to process escrow ${escrow.publicKey}:`, error);
      }
    }
  }
}

// Run bot every hour
setInterval(() => escrowCrankBot(program), 60 * 60 * 1000);
```

---

### 4. Top Up Escrow (`topup_escrow`)

**Purpose**: Add more USDC to existing escrow

**Parameters**:
```rust
pub struct TopUpEscrowParams {
    pub topup_amount: u64,  // Additional USDC to add
}
```

**Frontend Integration**:
```typescript
async function topUpEscrow(
  program: Program,
  member: Keypair,
  membership: PublicKey,
  topupAmount: BN
) {
  const escrow = await program.account.paymentEscrow.fetch(escrowPda);

  const [escrowPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("escrow"), membership.toBuffer()],
    program.programId
  );

  const usdcMint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

  const escrowUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    escrowPda,
    true
  );

  const memberUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    member.publicKey
  );

  const tx = await program.methods
    .topupEscrow({
      topupAmount: topupAmount,
    })
    .accounts({
      membership: membership,
      paymentEscrow: escrowPda,
      escrowUsdcAccount: escrowUsdcAccount,
      memberUsdcAccount: memberUsdcAccount,
      member: member.publicKey,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .signers([member])
    .rpc();

  console.log("Escrow topped up:", tx);
  return tx;
}

// Example: Add 2 more months
const topupAmount = new BN(100_000_000); // 100 USDC
await topUpEscrow(program, memberKeypair, membershipPda, topupAmount);
```

---

### 5. Refund Escrow (`refund_escrow`)

**Purpose**: Refund remaining escrow balance and close account

**No Parameters**

**Frontend Integration**:
```typescript
async function refundEscrow(
  program: Program,
  member: Keypair,
  membership: PublicKey
) {
  const [escrowPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("escrow"), membership.toBuffer()],
    program.programId
  );

  const escrow = await program.account.paymentEscrow.fetch(escrowPda);

  const usdcMint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

  const escrowUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    escrowPda,
    true
  );

  const memberUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    member.publicKey
  );

  const tx = await program.methods
    .refundEscrow()
    .accounts({
      membership: membership,
      paymentEscrow: escrowPda,
      escrowUsdcAccount: escrowUsdcAccount,
      memberUsdcAccount: memberUsdcAccount,
      member: member.publicKey,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .signers([member])
    .rpc();

  console.log("Escrow refunded and closed:", tx);
  return tx;
}
```

---

## Complete User Flows

### Flow 1: One-Time Payment
```typescript
// User purchases Gold membership with one-time payment
async function purchaseWithOneTimePayment() {
  // Step 1: Mint membership NFT (Section 1)
  const { membershipPda } = await mintMembership(
    program,
    memberKeypair,
    creatorPubkey,
    { tier: "gold", metadataUri: "https://..." }
  );

  // Step 2: Process USDC payment
  const tierPrice = new BN(50_000_000); // 50 USDC
  await processPayment(
    program,
    memberKeypair,
    creatorPubkey,
    membershipPda,
    tierPrice,
    "initial"
  );

  console.log("Membership purchased!");
}
```

### Flow 2: Recurring Subscription
```typescript
// User sets up auto-renewing subscription
async function setupRecurringSubscription() {
  // Step 1: Mint membership NFT
  const { membershipPda } = await mintMembership(
    program,
    memberKeypair,
    creatorPubkey,
    { tier: "gold", metadataUri: "https://..." }
  );

  // Step 2: Process first payment
  const tierPrice = new BN(50_000_000); // 50 USDC
  await processPayment(
    program,
    memberKeypair,
    creatorPubkey,
    membershipPda,
    tierPrice,
    "initial"
  );

  // Step 3: Setup escrow for future payments
  const THIRTY_DAYS = new BN(30 * 24 * 60 * 60);
  const depositAmount = new BN(300_000_000); // 300 USDC (6 months)
  await setupEscrow(
    program,
    memberKeypair,
    creatorPubkey,
    membershipPda,
    depositAmount,
    THIRTY_DAYS
  );

  console.log("Recurring subscription setup!");
}
```

### Flow 3: Renewal
```typescript
// User manually renews expired membership
async function renewMembership() {
  // Step 1: Process renewal payment
  const tierPrice = new BN(50_000_000); // 50 USDC
  await processPayment(
    program,
    memberKeypair,
    creatorPubkey,
    membershipPda,
    tierPrice,
    "renewal"
  );

  // Step 2: Renew membership (Section 1)
  await program.methods
    .renewMembership()
    .accounts({
      creatorProfile: creatorProfilePda,
      creator: creatorPubkey,
      membership: membershipPda,
      member: member.publicKey,
    })
    .rpc();

  console.log("Membership renewed!");
}
```

## Payment Calculations

### Fee Split Example
```
Tier Price: 50 USDC
Platform Fee: 5% (500 basis points)

Platform Amount = 50 * 500 / 10000 = 2.5 USDC
Creator Amount = 50 - 2.5 = 47.5 USDC

In lamports (6 decimals):
Platform Amount = 50_000_000 * 500 / 10000 = 2_500_000
Creator Amount = 50_000_000 - 2_500_000 = 47_500_000
```

### Escrow Calculations
```
Payment Amount: 50 USDC
Deposit: 150 USDC
Remaining Payments = 150 / 50 = 3 payments

After 1st payment:
Balance = 150 - 50 = 100 USDC
Remaining = 100 / 50 = 2 payments

After 2nd payment:
Balance = 100 - 50 = 50 USDC
Remaining = 50 / 50 = 1 payment

After 3rd payment:
Balance = 50 - 50 = 0 USDC
Remaining = 0 payments → Escrow deactivated
```

## USDC Token Information

### Mainnet
```
Mint: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
Decimals: 6
1 USDC = 1_000_000 lamports
```

### Devnet
```
Mint: (Request from faucet or use testnet USDC)
Decimals: 6
```

### Getting USDC on Devnet
```bash
# Option 1: Use SPL Token Faucet
spl-token create-account EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
# Request airdrop from faucet websites

# Option 2: Create test USDC mint
spl-token create-token --decimals 6
spl-token create-account <YOUR_MINT>
spl-token mint <YOUR_MINT> 1000
```

## Security Considerations

### 1. Validate USDC Mint
Always verify the USDC mint address in constraints:
```rust
#[account(
    constraint = member_usdc_account.mint == usdc_mint.key() @ ErrorCode::InvalidUsdcMint
)]
```

### 2. Verify Account Ownership
Check that token accounts are owned by the correct authorities:
```rust
#[account(
    constraint = creator_usdc_account.owner == creator_profile.treasury
)]
```

### 3. Amount Validation
Verify payment amounts match expected tier prices:
```rust
require!(
    params.expected_amount == tier_price,
    ErrorCode::PaymentAmountMismatch
);
```

### 4. Escrow Balance Checks
Prevent processing when insufficient balance:
```rust
require!(
    payment_escrow.has_sufficient_balance(),
    ErrorCode::InsufficientEscrowBalance
);
```

### 5. Time Validation
Ensure payments are only processed when due:
```rust
require!(
    payment_escrow.is_payment_due(current_time),
    ErrorCode::PaymentNotDue
);
```

## Best Practices

### Frontend
1. **Always check USDC balance** before attempting payment
2. **Fetch latest prices** from creator profile before payment
3. **Handle insufficient funds** gracefully with user feedback
4. **Show fee breakdown** to users (creator amount vs platform fee)
5. **Monitor escrow balance** and prompt users to top up
6. **Display next payment date** for recurring subscriptions

### Backend/Bots
1. **Run crank bots** to process escrow payments automatically
2. **Monitor for failures** and implement retry logic
3. **Send notifications** to users when escrow balance is low
4. **Log all transactions** for audit trails
5. **Implement rate limiting** to avoid spamming the network

## Error Handling

```typescript
try {
  await processPayment(...);
} catch (error) {
  if (error.message.includes("PaymentAmountMismatch")) {
    console.error("Payment amount doesn't match tier price");
    // Fetch latest price and retry
  } else if (error.message.includes("InsufficientEscrowBalance")) {
    console.error("Not enough USDC in escrow");
    // Prompt user to top up
  } else if (error.message.includes("PaymentNotDue")) {
    console.error("Payment not yet due");
    // Wait until next_payment_time
  }
}
```

## Testing

### Local Testing with Mock USDC
```typescript
// Create test USDC mint for local testing
const usdcMint = await createMint(
  connection,
  payer,
  mintAuthority.publicKey,
  null,
  6  // USDC decimals
);

// Create token accounts
const memberAccount = await createAccount(
  connection,
  payer,
  usdcMint,
  member.publicKey
);

// Mint test USDC
await mintTo(
  connection,
  payer,
  usdcMint,
  memberAccount,
  mintAuthority,
  1000_000_000  // 1000 USDC
);
```

## Summary

Section 2 delivers:
- ✅ Complete USDC payment processing with automatic fee splits
- ✅ Recurring subscription system with escrow
- ✅ Permissionless crank for automated payments
- ✅ Escrow management (setup, top up, refund)
- ✅ Payment tracking and history
- ✅ Frontend integration examples
- ✅ Security best practices

**Ready for**: Frontend integration and Section 3 (Governance Engine).
