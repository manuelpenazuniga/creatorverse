# Creatorverse Testing & Automation Guide

## Overview

This guide provides comprehensive documentation for all testing and automation scripts in the Creatorverse project. The scripts are organized logically to support deployment, NFT minting, payment simulation, and governance testing on Solana devnet/mainnet.

---

## Table of Contents

1. [Setup Requirements](#setup-requirements)
2. [Script Overview](#script-overview)
3. [Deployment Scripts](#deployment-scripts)
4. [NFT Minting Scripts](#nft-minting-scripts)
5. [Payment Simulation Scripts](#payment-simulation-scripts)
6. [Governance Testing Scripts](#governance-testing-scripts)
7. [Helper Utilities](#helper-utilities)
8. [Full Integration Test](#full-integration-test)
9. [Troubleshooting](#troubleshooting)

---

## Setup Requirements

### Prerequisites

1. **Solana CLI** (v1.18+)
   ```bash
   sh -c "$(curl -sSfL https://release.solana.com/stable/install)"
   ```

2. **Anchor CLI** (v0.31.1)
   ```bash
   npm install -g @coral-xyz/anchor-cli
   ```

3. **Node.js** (v18+) and TypeScript
   ```bash
   npm install -g typescript ts-node
   ```

4. **Project Dependencies**
   ```bash
   npm install
   ```

### Wallet Setup

Create a Solana wallet for testing:

```bash
solana-keygen new --outfile ~/.config/solana/id.json
```

Fund your devnet wallet:

```bash
solana airdrop 5 --url devnet
```

Verify balance:

```bash
solana balance --url devnet
```

### Environment Configuration

Create `.env` file in project root:

```bash
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com
ANCHOR_WALLET=~/.config/solana/id.json
```

---

## Script Overview

### Directory Structure

```
scripts/
├── deploy.ts                   # Deploy program and initialize platform
├── create-creator.ts           # Create creator profile
├── mint-membership.ts          # Mint NFT membership
├── process-payment.ts          # Process USDC payment
├── setup-escrow.ts             # Setup subscription escrow
├── create-proposal.ts          # Create governance proposal
├── cast-vote.ts                # Cast weighted vote
├── finalize-proposal.ts        # Finalize proposal
└── helpers/
    ├── setup-test-usdc.ts      # Create test USDC mint
    ├── check-accounts.ts       # Check all account states
    └── run-full-test.sh        # Complete integration test
```

### Script Categories

1. **Deployment** - Initial program setup
2. **Creator Management** - Profile and configuration
3. **Membership** - NFT minting and management
4. **Payments** - USDC transfers and subscriptions
5. **Governance** - Proposals and voting
6. **Utilities** - Helper tools for testing

---

## Deployment Scripts

### 1. Deploy Program (`deploy.ts`)

**Purpose**: Deploys the Creatorverse program to devnet/mainnet and initializes the platform account.

**Usage**:
```bash
# Deploy to devnet
anchor deploy --provider.cluster devnet
ts-node scripts/deploy.ts --network=devnet

# Deploy to mainnet
anchor deploy --provider.cluster mainnet
ts-node scripts/deploy.ts --network=mainnet
```

**What it does**:
1. Verifies program deployment on-chain
2. Initializes Platform PDA with fee configuration
3. Generates treasury keypair
4. Saves deployment config to `config/deployment-{network}.json`

**Configuration Saved**:
- `programId` - Deployed program address
- `platformPda` - Platform account PDA
- `authority` - Platform authority pubkey
- `treasury` - Platform treasury pubkey
- `platformFeeBps` - Fee percentage (default 5%)

**Example Output**:
```
🚀 Creatorverse Deployment Script
==================================
Network: devnet
RPC: https://api.devnet.solana.com

Authority: 8xK7...9zL2
Balance: 5.0 SOL

Program ID: Fg6P...Rs9u

✅ Program deployed successfully!
✅ Platform initialized!
   Transaction: 5nX...Qw2

📄 Configuration saved to: config/deployment-devnet.json
```

**Requirements**:
- At least 5 SOL in authority wallet for rent and fees
- Program built with `anchor build`
- Program keypair at `target/deploy/creatorverse-keypair.json`

---

## NFT Minting Scripts

### 2. Create Creator Profile (`create-creator.ts`)

**Purpose**: Creates a creator profile on-chain with governance configuration.

**Usage**:
```bash
# Create profile for default wallet
ts-node scripts/create-creator.ts --network=devnet

# Create profile for specific creator
ts-node scripts/create-creator.ts --network=devnet --creator=/path/to/keypair.json
```

**Interactive Prompts**:
- Name (max 50 chars)
- Bio (max 200 chars)
- Profile Image URI
- Website URL

**What it does**:
1. Creates CreatorProfile PDA
2. Initializes GovernanceConfig PDA
3. Sets tier pricing (Bronze: 10 USDC, Silver: 25 USDC, Gold: 50 USDC)
4. Generates treasury keypair for receiving payments
5. Saves creator config to `config/creator-{address}.json`

**Example Output**:
```
👤 Create Creator Profile
=========================
Network: devnet

Creator: 8xK7...9zL2
Balance: 5.0 SOL

Creator Profile PDA: 3Ry...Kp9
Governance Config PDA: 7Lm...Xt2

Enter creator profile information:

Name (max 50 chars): TestCreator
Bio (max 200 chars): A test creator for integration testing
Profile Image URI (IPFS/URL): https://example.com/profile.jpg
Website URL (optional): https://example.com

Generated Treasury: 9Qw...Ld4

✅ Creator profile created!
   Transaction: 2Xn...Wr5

✅ Governance initialized!
   Transaction: 4Kp...Zh3
```

**Requirements**:
- Platform must be initialized
- At least 0.1 SOL for rent and fees

---

### 3. Mint Membership NFT (`mint-membership.ts`)

**Purpose**: Mints a membership NFT for a specific tier (Bronze/Silver/Gold).

**Usage**:
```bash
# Mint Bronze membership for default wallet
ts-node scripts/mint-membership.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --tier=bronze

# Mint Silver membership for specific member
ts-node scripts/mint-membership.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --tier=silver \
    --member=/path/to/member-keypair.json

# Mint Gold membership
ts-node scripts/mint-membership.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --tier=gold
```

**Parameters**:
- `--network`: Network (devnet/mainnet/localhost)
- `--creator`: Creator public key (required)
- `--tier`: Membership tier (bronze/silver/gold)
- `--member`: Member keypair path (optional, defaults to ~/.config/solana/id.json)

**What it does**:
1. Derives Membership PDA
2. Generates NFT mint keypair
3. Creates associated token account for member
4. Mints SPL token (0 decimals, supply 1) to member
5. Sets tier, expiry (30 days), and metadata
6. Updates creator statistics
7. Saves membership info to `config/membership-{address}.json`

**Example Output**:
```
🎫 Mint Membership NFT
======================
Network: devnet
Tier: BRONZE

Creator: 3Ry...Kp9
Member: 8xK7...9zL2
Member Balance: 1.0 SOL

Creator Profile PDA: 3Ry...Kp9
Membership PDA: 5Nx...Qm1

✅ Creator Profile found: TestCreator

Mint (NFT): 7Jk...Wp8
Member Token Account: 9Ld...Rs3

🔨 Minting membership NFT...

✅ Membership NFT minted!
   Transaction: 6Pl...Xt9

📋 Membership Details:
   Tier: BRONZE
   NFT Mint: 7Jk...Wp8
   Joined: 2025-01-15T10:30:00Z
   Expires: 2025-02-14T10:30:00Z
   Voting Power: 1x
   Renewal Count: 0

📊 Updated Creator Stats:
   Total Members: 1
   Bronze: 1
   Silver: 0
   Gold: 0
```

**Requirements**:
- Creator profile must exist
- At least 0.1 SOL for rent and fees
- Member wallet must have sufficient SOL

**Voting Power**:
- Bronze: 1x
- Silver: 3x
- Gold: 5x

---

## Payment Simulation Scripts

### 4. Process Payment (`process-payment.ts`)

**Purpose**: Simulates a USDC payment for membership with automatic fee splitting.

**Usage**:
```bash
# Process 10 USDC payment (default)
ts-node scripts/process-payment.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY>

# Process custom amount
ts-node scripts/process-payment.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --amount=25

# Specific member
ts-node scripts/process-payment.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --amount=50 \
    --member=/path/to/keypair.json
```

**Parameters**:
- `--network`: Network
- `--creator`: Creator public key (required)
- `--amount`: USDC amount (default: 10)
- `--member`: Member keypair path (optional)

**What it does**:
1. Fetches platform fee configuration (default 5%)
2. Calculates fee split:
   - Platform fee: amount × platformFeeBps / 10000
   - Creator amount: amount - platform fee
3. Transfers USDC from member to creator and platform treasuries
4. Creates PaymentRecord PDA with timestamp
5. Saves payment info to `config/payment-{id}.json`

**Fee Split Example** (10 USDC):
- Platform Fee (5%): 0.50 USDC
- Creator Amount (95%): 9.50 USDC

**Example Output**:
```
💰 Process USDC Payment
=======================
Network: devnet
Amount: 10 USDC

Creator: 3Ry...Kp9
Member: 8xK7...9zL2
USDC Mint: EPj...Dt1v

✅ Membership found: BRONZE

📊 Fee Configuration:
   Platform Fee: 5%
   Platform Amount: 0.5 USDC
   Creator Amount: 9.5 USDC

💳 Token Accounts:
   Member: 4Kp...Zh3
   Creator: 7Lm...Xt2
   Platform: 9Qw...Ld4

🔍 Checking USDC balances...
   Member USDC: 100 USDC

Payment Record PDA: 6Mn...Rs9

💸 Processing payment...

✅ Payment processed!
   Transaction: 8Xr...Qw2

📋 Payment Record:
   Payment ID: 1705315800000
   Amount: 10 USDC
   Type: initial
   Timestamp: 2025-01-15T10:30:00Z

💰 Updated Balances:
   Member: 90 USDC
   Creator: 9.5 USDC
   Platform: 0.5 USDC
```

**Requirements**:
- Membership must exist
- Member USDC account with sufficient balance
- USDC mint address configured (devnet uses test mint)

**USDC Setup**:
For devnet testing, use `setup-test-usdc.ts` to create a test USDC mint and fund accounts.

---

### 5. Setup Escrow (`setup-escrow.ts`)

**Purpose**: Sets up a payment escrow for automatic membership renewals (subscription model).

**Usage**:
```bash
# Setup 6-month escrow (default)
ts-node scripts/setup-escrow.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY>

# Custom duration
ts-node scripts/setup-escrow.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --months=12

# Specific member
ts-node scripts/setup-escrow.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --months=3 \
    --member=/path/to/keypair.json
```

**Parameters**:
- `--network`: Network
- `--creator`: Creator public key (required)
- `--months`: Number of months to prepay (default: 6)
- `--member`: Member keypair path (optional)

**What it does**:
1. Fetches membership tier and pricing
2. Calculates total deposit: monthlyAmount × months
3. Creates PaymentEscrow PDA
4. Creates escrow USDC token account
5. Transfers USDC from member to escrow
6. Sets payment interval (30 days) and next payment time
7. Saves escrow info to `config/escrow-{address}.json`

**Deposit Calculation**:
- Bronze (10 USDC/month × 6 months) = 60 USDC
- Silver (25 USDC/month × 6 months) = 150 USDC
- Gold (50 USDC/month × 6 months) = 300 USDC

**Example Output**:
```
🔒 Setup Payment Escrow (Subscription)
=======================================
Network: devnet
Duration: 6 months

Creator: 3Ry...Kp9
Member: 8xK7...9zL2

Membership PDA: 5Nx...Qm1
Escrow PDA: 2Yp...Kw7

✅ Membership found: BRONZE

💰 Escrow Details:
   Monthly Payment: 10 USDC
   Total Deposit: 60 USDC
   Payment Interval: 30 days
   Number of Renewals: 6

💳 Token Accounts:
   Member: 4Kp...Zh3
   Escrow: 8Rt...Lm2

💵 Member USDC Balance: 90 USDC

🔨 Setting up escrow...

✅ Escrow setup complete!
   Transaction: 3Ln...Xp4

📋 Escrow Details:
   Balance: 60 USDC
   Payment Amount: 10 USDC
   Next Payment: 2025-02-14T10:30:00Z
   Active: true

💰 Updated Member Balance: 30 USDC
```

**Requirements**:
- Membership must exist
- Member USDC balance ≥ monthly amount × months
- Escrow does not already exist for this membership

**Automated Renewals**:
After setup, anyone can call `process_escrow_payment` instruction when payment is due (permissionless crank). The instruction will:
1. Check if payment interval has passed
2. Transfer monthly amount from escrow to creator/platform
3. Extend membership expiry by 30 days
4. Update next payment time
5. Deactivate escrow if balance insufficient

---

## Governance Testing Scripts

### 6. Create Proposal (`create-proposal.ts`)

**Purpose**: Creates a governance proposal. **Only Gold tier members can create proposals.**

**Usage**:
```bash
# Create proposal with default member
ts-node scripts/create-proposal.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY>

# Specific category and member
ts-node scripts/create-proposal.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --category=treasury \
    --member=/path/to/gold-member-keypair.json
```

**Parameters**:
- `--network`: Network
- `--creator`: Creator public key (required)
- `--category`: Proposal category (content/treasury/governance/membership/platform/other)
- `--member`: Member keypair path (optional, must be Gold tier)

**Interactive Prompts**:
- Title (max 100 chars)
- Description (max 500 chars)
- Voting duration in days (default: 7)
- Quorum percentage (default: 20%)

**What it does**:
1. Verifies member has Gold tier membership
2. Fetches next proposal ID from GovernanceConfig
3. Derives Proposal PDA
4. Creates proposal with:
   - Title, description, category
   - Voting end time (current time + duration)
   - Quorum requirement
   - Initial status: Active
5. Increments proposal count
6. Saves proposal info to `config/proposal-{id}.json`

**Example Output**:
```
🗳️  Create Governance Proposal
==============================
Network: devnet
Category: treasury

Creator: 3Ry...Kp9
Proposer: 7Jk...Wp8

Governance Config PDA: 7Lm...Xt2
Membership PDA: 9Ld...Rs3

✅ Membership found: GOLD
✅ Gold tier verified

📊 Governance Stats:
   Total Proposals: 0
   Total Votes Cast: 0
   Next Proposal ID: 0

Enter proposal details:

Title (max 100 chars): Increase creator revenue share
Description (max 500 chars): Proposal to increase creator revenue share from 95% to 97%
Voting duration (days, default 7): 7
Quorum percentage (default 20): 20

Proposal PDA: 4Mp...Xz6

📝 Creating proposal...

✅ Proposal created!
   Transaction: 5Qw...Ld9

📋 Proposal Details:
   ID: 0
   Title: Increase creator revenue share
   Category: treasury
   Status: active
   Quorum: 20%
   Created: 2025-01-15T10:30:00Z
   Voting Ends: 2025-01-22T10:30:00Z

📊 Vote Tallies:
   For: 0
   Against: 0
   Abstain: 0
```

**Requirements**:
- Creator profile must exist
- Proposer must have Gold tier membership
- Membership must not be expired

**Proposal Categories**:
- `content` - Content creation/management decisions
- `treasury` - Financial allocations
- `governance` - Governance rule changes
- `membership` - Membership tier adjustments
- `platform` - Platform-wide changes
- `other` - Miscellaneous proposals

---

### 7. Cast Vote (`cast-vote.ts`)

**Purpose**: Casts a weighted vote on a proposal based on membership tier.

**Usage**:
```bash
# Vote FOR
ts-node scripts/cast-vote.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --proposal=0 \
    --choice=for

# Vote AGAINST
ts-node scripts/cast-vote.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --proposal=0 \
    --choice=against

# Vote ABSTAIN
ts-node scripts/cast-vote.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --proposal=0 \
    --choice=abstain

# Specific member
ts-node scripts/cast-vote.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --proposal=0 \
    --choice=for \
    --member=/path/to/keypair.json
```

**Parameters**:
- `--network`: Network
- `--creator`: Creator public key (required)
- `--proposal`: Proposal ID (required)
- `--choice`: Vote choice (for/against/abstain)
- `--member`: Member keypair path (optional)

**What it does**:
1. Verifies membership exists and is not expired
2. Checks proposal is active and voting period not ended
3. Prevents duplicate voting (checks if Vote PDA exists)
4. Calculates voting power from tier:
   - Bronze: 1x
   - Silver: 3x
   - Gold: 5x
5. Creates Vote PDA with choice and power
6. Updates proposal vote tallies
7. Increments governance total votes cast
8. Saves vote info to `config/vote-{proposalId}-{address}.json`

**Example Output**:
```
🗳️  Cast Vote
=============
Network: devnet
Proposal ID: 0
Vote: FOR

Creator: 3Ry...Kp9
Voter: 8xK7...9zL2

Proposal PDA: 4Mp...Xz6
Membership PDA: 5Nx...Qm1
Vote PDA: 6Nr...Lw3

✅ Membership found: BRONZE
   Voting Power: 1x

📋 Proposal: "Increase creator revenue share"
   Status: active
   Category: treasury
   Voting Ends: 2025-01-22T10:30:00Z

📊 Current Vote Tallies:
   For: 0
   Against: 0
   Abstain: 0

🗳️  Casting vote: FOR...

✅ Vote cast successfully!
   Transaction: 7Kp...Zh8

📊 Updated Vote Tallies:
   For: 1
   Against: 0
   Abstain: 0

📋 Vote Record:
   Choice: FOR
   Voting Power: 1x
   Timestamp: 2025-01-15T10:35:00Z

📈 Current Results:
   For: 100.0%
   Against: 0.0%
   Abstain: 0.0%
```

**Requirements**:
- Membership must exist and not be expired
- Proposal must be active
- Voting period must not have ended
- Voter must not have already voted on this proposal

**Error Handling**:
- `AlreadyVoted` - Voter has already cast a vote
- `MembershipExpired` - Membership has expired
- `ProposalNotActive` - Proposal is not in active status
- Voting period ended - Current time ≥ votingEndTime

---

### 8. Finalize Proposal (`finalize-proposal.ts`)

**Purpose**: Finalizes a proposal after voting period ends. **This is permissionless - anyone can call it.**

**Usage**:
```bash
# Finalize proposal 0
ts-node scripts/finalize-proposal.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --proposal=0

# Specific finalizer (anyone can finalize)
ts-node scripts/finalize-proposal.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --proposal=0 \
    --finalizer=/path/to/any-keypair.json
```

**Parameters**:
- `--network`: Network
- `--creator`: Creator public key (required)
- `--proposal`: Proposal ID (required)
- `--finalizer`: Finalizer keypair path (optional, can be anyone)

**What it does**:
1. Fetches proposal and checks if already finalized
2. Verifies voting period has ended
3. Calculates total votes and participation percentage
4. Checks if quorum was reached
5. Determines outcome:
   - **Passed**: votesFor > votesAgainst AND quorum met
   - **Rejected**: votesAgainst ≥ votesFor OR quorum not met
6. Updates proposal status
7. Saves finalization info to `config/finalized-proposal-{id}.json`

**Outcome Logic**:
```
if votingEndTime > currentTime:
    Error: Voting still active

totalVotes = votesFor + votesAgainst + votesAbstain
participationPercentage = (totalVotes / totalPossibleVotingPower) × 100

if participationPercentage < quorumPercentage:
    status = Rejected (quorum not met)
else if votesFor > votesAgainst:
    status = Passed
else:
    status = Rejected
```

**Example Output**:
```
🏁 Finalize Proposal
====================
Network: devnet
Proposal ID: 0

Creator: 3Ry...Kp9
Finalizer: 8xK7...9zL2
   (Anyone can finalize - this is permissionless)

Proposal PDA: 4Mp...Xz6

📋 Proposal: "Increase creator revenue share"
   Category: treasury
   Status: active
   Quorum Required: 20%
   Voting Ends: 2025-01-22T10:30:00Z

✅ Voting period has ended

📊 Final Vote Tallies:
   For: 9
   Against: 0
   Abstain: 0

📈 Vote Distribution:
   For: 100.0%
   Against: 0.0%
   Abstain: 0.0%

🔢 Voting Power Analysis:
   Total Possible: 9
   Total Cast: 9
   Participation: 100.0%
   Quorum Met: ✅ YES

🎯 Predicted Outcome: PASS ✅

🔨 Finalizing proposal...

✅ Proposal finalized!
   Transaction: 3Qw...Xp9

📋 Final Status:
   PASSED
   Finalized At: 2025-01-22T10:35:00Z

📊 Final Results:
   For: 9
   Against: 0
   Abstain: 0

🎉 Proposal PASSED!

Next steps:
1. Review the proposal requirements
2. Implement the proposed changes
3. Update community on execution
```

**Requirements**:
- Proposal must exist
- Proposal must be in Active status
- Voting period must have ended (currentTime ≥ votingEndTime)

**Total Voting Power Calculation**:
```
totalPossibleVotingPower =
    (bronzeCount × 1) +
    (silverCount × 3) +
    (goldCount × 5)
```

---

## Helper Utilities

### 9. Setup Test USDC (`helpers/setup-test-usdc.ts`)

**Purpose**: Creates a test USDC mint on devnet for payment testing.

**Usage**:
```bash
# Create mint with 1000 USDC
ts-node scripts/helpers/setup-test-usdc.ts --network=devnet

# Custom amount
ts-node scripts/helpers/setup-test-usdc.ts --network=devnet --amount=10000
```

**What it does**:
1. Creates SPL token mint with 6 decimals (like real USDC)
2. Creates associated token account for authority
3. Mints initial supply to authority account
4. Saves mint config to `config/test-usdc-{network}.json`

**Example Output**:
```
💵 Setup Test USDC
==================
Network: devnet
Amount: 1000 USDC

Authority: 8xK7...9zL2
Balance: 2.5 SOL

🔨 Creating test USDC mint...

✅ Test USDC mint created: EPj...Dt1v

💳 Creating token account...

✅ Token account: 4Kp...Zh3

🪙 Minting 1000 test USDC...

✅ Minted 1000 USDC
   Transaction: 5Qw...Ld9

📄 Test USDC config saved to: config/test-usdc-devnet.json

✅ Setup complete!

To use this test USDC:
1. Update scripts to use this mint address
2. Mint: EPj...Dt1v
3. Fund other accounts with mintTo()

💡 Quick commands:
# Check balance:
spl-token balance EPj...Dt1v

# Transfer to another account:
spl-token transfer EPj...Dt1v <AMOUNT> <RECIPIENT>
```

---

### 10. Check Accounts (`helpers/check-accounts.ts`)

**Purpose**: Utility to check the state of all program accounts for debugging.

**Usage**:
```bash
# Check all accounts
ts-node scripts/helpers/check-accounts.ts --network=devnet

# Check specific creator
ts-node scripts/helpers/check-accounts.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY>
```

**What it displays**:
- Platform account (fee config, totals)
- All creator profiles (if no creator specified)
- Creator profile details (name, stats, revenue)
- Governance configuration
- All memberships (tier, status, expiry)
- All content items (type, tier requirement, views)
- All proposals (status, votes, timeline)

**Example Output**:
```
🔍 Check Program Accounts
=========================
Network: devnet

Program ID: Fg6P...Rs9u
Platform PDA: 2Yp...Kw7

🏛️  Platform Account
-------------------
✅ Platform initialized
   Authority: 8xK7...9zL2
   Treasury: 9Qw...Ld4
   Platform Fee: 5%
   Total Creators: 1
   Total Memberships: 3

📊 Creator: 3Ry...Kp9
=====================================

👤 Creator Profile
------------------
✅ Profile exists
   PDA: 3Ry...Kp9
   Name: TestCreator
   Bio: A test creator for integration testing
   Treasury: 7Lm...Xt2
   Total Members: 3
   - Bronze: 1
   - Silver: 1
   - Gold: 1
   Content Count: 0
   Total Revenue: 0 USDC

🗳️  Governance Config
---------------------
✅ Governance initialized
   PDA: 7Lm...Xt2
   Proposal Count: 1
   Total Votes Cast: 3
   Min Quorum: 10%

🎫 Memberships
--------------
1. BRONZE - ACTIVE
   Member: 8xK7...9zL2
   NFT Mint: 7Jk...Wp8
   Joined: 2025-01-15T10:30:00Z
   Expires: 2025-02-14T10:30:00Z
   Renewals: 0

2. SILVER - ACTIVE
   Member: 9Ld...Rs3
   NFT Mint: 6Mn...Xw4
   Joined: 2025-01-15T10:35:00Z
   Expires: 2025-02-14T10:35:00Z
   Renewals: 0

3. GOLD - ACTIVE
   Member: 7Jk...Wp8
   NFT Mint: 5Nx...Qm1
   Joined: 2025-01-15T10:40:00Z
   Expires: 2025-02-14T10:40:00Z
   Renewals: 0

📄 Content
----------
No content found

📜 Proposals
------------
1. Increase creator revenue share
   ID: 0
   Category: treasury
   Status: ACTIVE
   For: 9
   Against: 0
   Abstain: 0
   Ends: 2025-01-22T10:30:00Z

✅ Account check complete!
```

---

## Full Integration Test

### 11. Run Full Test (`helpers/run-full-test.sh`)

**Purpose**: Complete end-to-end test of all Creatorverse functionality.

**Usage**:
```bash
# Run on devnet
./scripts/helpers/run-full-test.sh devnet

# Run on localhost
./scripts/helpers/run-full-test.sh localhost
```

**Test Flow**:
1. ✅ Check if program deployed
2. ✅ Create creator profile (if not exists)
3. ✅ Mint Bronze membership
4. ✅ Generate and fund Silver member keypair
5. ✅ Mint Silver membership
6. ✅ Generate and fund Gold member keypair
7. ✅ Mint Gold membership
8. ✅ Create governance proposal (Gold member)
9. ✅ Cast votes from all three members
10. ✅ Check final account states

**What it tests**:
- Program deployment and initialization
- Creator profile creation with governance
- NFT minting for all three tiers
- Tier-based voting power (1x + 3x + 5x = 9x total)
- Proposal creation (Gold tier only)
- Weighted voting system
- Account state tracking

**Example Output**:
```
═══════════════════════════════════════════════════════
  Creatorverse Full Integration Test
  Network: devnet
═══════════════════════════════════════════════════════

✅ Program deployed: Fg6P...Rs9u

════ Step 1: Creator Profile ════

✅ Creator: 8xK7...9zL2

════ Step 2: Mint Bronze Membership ════

✅ Membership NFT minted!

════ Step 3: Process Payment (Bronze) ════

⚠️  Skipping payment (requires USDC setup)
   Run manually: ts-node scripts/process-payment.ts --network=devnet --creator=3Ry...Kp9

════ Step 4: Mint Silver Membership ════

✅ Generated Silver member keypair
   Airdropping SOL to 9Ld...Rs3...
✅ Membership NFT minted!

════ Step 5: Mint Gold Membership ════

✅ Generated Gold member keypair
   Airdropping SOL to 7Jk...Wp8...
✅ Membership NFT minted!

════ Step 6: Create Governance Proposal ════

✅ Proposal created!

════ Step 7: Cast Votes ════

Bronze member voting FOR...
✅ Vote cast successfully!

Silver member voting FOR...
✅ Vote cast successfully!

Gold member voting FOR...
✅ Vote cast successfully!

════ Step 8: Final Account Check ════

[Account states displayed]

═══════════════════════════════════════════════════════
✅ Integration Test Complete!
═══════════════════════════════════════════════════════

Summary:
  - Program deployed and initialized
  - Creator profile created
  - 3 memberships minted (Bronze, Silver, Gold)
  - 1 governance proposal created
  - 3 votes cast (total 9x voting power)

Next steps:
  1. Setup test USDC: ts-node scripts/helpers/setup-test-usdc.ts
  2. Process payments: ts-node scripts/process-payment.ts
  3. Wait 7 days for voting period
  4. Finalize proposal: ts-node scripts/finalize-proposal.ts --proposal=0

═══════════════════════════════════════════════════════
```

---

## Troubleshooting

### Common Issues

#### 1. "Deployment config not found"

**Error**: `❌ Deployment config not found. Run deploy.ts first.`

**Solution**:
```bash
# Deploy program first
anchor deploy --provider.cluster devnet
ts-node scripts/deploy.ts --network=devnet
```

---

#### 2. "Insufficient balance"

**Error**: `❌ Insufficient balance. Need at least X SOL`

**Solution**:
```bash
# Airdrop SOL on devnet
solana airdrop 5 --url devnet

# Check balance
solana balance --url devnet
```

---

#### 3. "Member USDC account not found"

**Error**: `❌ Member USDC account not found or insufficient balance`

**Solution**:
```bash
# Create test USDC mint
ts-node scripts/helpers/setup-test-usdc.ts --network=devnet --amount=1000

# Create ATA for member
spl-token create-account <USDC_MINT> --owner <MEMBER_PUBKEY>

# Transfer USDC
spl-token transfer <USDC_MINT> 100 <MEMBER_PUBKEY>
```

---

#### 4. "Only Gold tier members can create proposals"

**Error**: `❌ Only Gold tier members can create proposals!`

**Solution**:
```bash
# Mint Gold membership first
ts-node scripts/mint-membership.ts \
    --network=devnet \
    --creator=<CREATOR_PUBKEY> \
    --tier=gold
```

---

#### 5. "Voting period has not ended yet"

**Error**: `❌ Voting period has not ended yet!`

**Solution**:
Wait until voting end time or create proposal with shorter duration:
```bash
ts-node scripts/create-proposal.ts --network=devnet --creator=<CREATOR_PUBKEY>
# Enter 1 day instead of 7 when prompted
```

---

#### 6. "You have already voted on this proposal"

**Error**: `⚠️  You have already voted on this proposal!`

**Solution**:
This is expected behavior. Each wallet can only vote once per proposal. Use a different wallet to cast additional votes.

---

#### 7. Program deployment fails

**Error**: Various deployment errors

**Solutions**:
```bash
# Clean and rebuild
anchor clean
anchor build

# Verify program size (max 10 MB on devnet)
ls -lh target/deploy/creatorverse.so

# Use larger buffer if needed
solana program deploy target/deploy/creatorverse.so \
    --program-id target/deploy/creatorverse-keypair.json \
    --upgrade-authority ~/.config/solana/id.json
```

---

#### 8. Transaction simulation failed

**Error**: `Transaction simulation failed`

**Common Causes**:
- Insufficient rent-exempt balance
- Account already initialized
- Invalid account ownership
- Arithmetic overflow

**Debug Steps**:
```bash
# Check account info
solana account <ACCOUNT_PUBKEY> --url devnet

# View transaction logs
solana confirm -v <TRANSACTION_SIGNATURE> --url devnet

# Check program logs
solana logs --url devnet
```

---

### Testing Best Practices

1. **Start with Localhost**:
   ```bash
   # Terminal 1: Run local validator
   solana-test-validator

   # Terminal 2: Deploy and test
   anchor build
   anchor deploy --provider.cluster localhost
   ./scripts/helpers/run-full-test.sh localhost
   ```

2. **Use Separate Keypairs for Testing**:
   ```bash
   # Create test keypairs
   solana-keygen new --outfile ./config/test-member-1.json --no-passphrase
   solana-keygen new --outfile ./config/test-member-2.json --no-passphrase
   solana-keygen new --outfile ./config/test-member-3.json --no-passphrase

   # Fund them
   solana airdrop 2 $(solana-keygen pubkey ./config/test-member-1.json) --url devnet
   ```

3. **Check Account States Regularly**:
   ```bash
   ts-node scripts/helpers/check-accounts.ts --network=devnet --creator=<CREATOR_PUBKEY>
   ```

4. **Monitor Transaction Logs**:
   ```bash
   # Watch program logs
   solana logs <PROGRAM_ID> --url devnet
   ```

5. **Verify On-Chain Data**:
   Use Solana Explorer to verify:
   - https://explorer.solana.com/?cluster=devnet
   - Paste transaction signatures
   - Check account states

---

## Summary

This testing guide provides a complete framework for deploying, testing, and debugging the Creatorverse platform. The scripts are designed to be:

- **Modular**: Each script handles a specific function
- **Self-documenting**: Clear output with step-by-step progress
- **Error-resilient**: Comprehensive error handling and helpful messages
- **Production-ready**: Configurable for devnet/mainnet deployment

All scripts save configuration files to `config/` for reference and debugging. Use `check-accounts.ts` to verify on-chain state at any point.

For production deployment, ensure you:
1. Test thoroughly on devnet first
2. Use secure keypair management
3. Configure proper RPC endpoints
4. Monitor transactions and account states
5. Have sufficient SOL for rent and fees

---

## Additional Resources

- **Solana Documentation**: https://docs.solana.com
- **Anchor Documentation**: https://www.anchor-lang.com
- **SPL Token CLI**: https://spl.solana.com/token
- **Solana Explorer**: https://explorer.solana.com
- **Solana Cookbook**: https://solanacookbook.com

---

**Version**: 1.0.0
**Last Updated**: January 2025
**Status**: ✅ Complete and Ready for Testing
