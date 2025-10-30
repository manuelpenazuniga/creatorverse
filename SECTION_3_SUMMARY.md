# Section 3: Governance Engine - COMPLETE

## Overview

Section 3 delivers a comprehensive on-chain governance system with **tier-based voting power**, enabling decentralized community decision-making for creator communities.

## ✅ Deliverables Complete

### 1. **Governance State Accounts** (`programs/creatorverse/src/state/governance.rs`)

#### GovernanceConfig
- **Purpose**: Stores governance parameters per creator
- **Size**: 87 bytes
- **Features**:
  - Configurable voting periods (min/max)
  - Adjustable quorum requirements
  - Minimum proposer power threshold
  - Statistics tracking (proposals, votes)
  - Enable/disable governance

#### Proposal
- **Purpose**: Represents governance proposals with voting state
- **Size**: 831 bytes
- **Features**:
  - Title and description (64 + 500 chars)
  - Category classification (6 types)
  - Time-based voting windows
  - Vote tallies (for/against/abstain)
  - Voting power tracking
  - Status management (6 states)
  - Quorum calculation methods

#### Vote
- **Purpose**: Individual member vote records
- **Size**: 122 bytes
- **Features**:
  - Links to proposal and membership
  - Vote choice (For/Against/Abstain)
  - Voting power at time of vote
  - Timestamp for audit trail

### 2. **Enums and Types**

#### ProposalCategory
```rust
- ContentPolicy      // Content guidelines
- CommunityRules     // Behavior standards
- PricingChange      // Tier pricing decisions
- PlatformUpgrade    // Technical improvements
- TreasuryAllocation // Fund distribution
- General            // Other proposals
```

#### ProposalStatus
```rust
- Draft      // Created but not active
- Active     // Currently accepting votes
- Succeeded  // Passed and ready for execution
- Defeated   // Failed to pass
- Executed   // Successfully executed
- Cancelled  // Cancelled by proposer
```

#### VoteChoice
```rust
- For      // Support the proposal
- Against  // Oppose the proposal
- Abstain  // No opinion, counted for quorum
```

### 3. **Governance Instructions**

#### initialize_governance
**Purpose**: Enable governance for a creator's community

**Features**:
- Sets voting period ranges (3-14 days default)
- Configures quorum percentage (10% default)
- Sets minimum proposer power (Gold = 5 default)
- Customizable parameters

**Example**:
```typescript
await initializeGovernance(program, creator, {
  minVotingPeriod: 7 * 24 * 60 * 60,  // 7 days
  defaultQuorum: 15,  // 15% participation required
});
```

#### create_proposal
**Purpose**: Create new governance proposal

**Requirements**:
- Valid, non-expired membership
- Voting power ≥ min_proposer_power (default: Gold tier)

**Features**:
- Flexible voting periods within config ranges
- Custom quorum overrides
- Category classification
- Immediate activation upon creation

**Example**:
```typescript
await createProposal(program, proposer, creator, {
  title: "Reduce Silver Tier Price",
  description: "Lower from 25 to 20 USDC...",
  category: "pricingChange",
  votingPeriodDays: 7,
  quorum: 15,
});
```

#### cast_vote
**Purpose**: Cast weighted vote on proposal

**Voting Power by Tier**:
- **Bronze**: 1x voting power
- **Silver**: 3x voting power
- **Gold**: 5x voting power

**Features**:
- One vote per member per proposal
- Power determined by tier at vote time
- Three choices: For/Against/Abstain
- Real-time tally updates

**Example**:
```typescript
// Gold member votes with 5x power
await castVote(program, goldMember, creator, proposalId, "for");
```

#### finalize_proposal
**Purpose**: Calculate final results after voting ends

**Permissionless**: Anyone can trigger finalization

**Result Logic**:
1. Check if votes_for > votes_against
2. Calculate participation percentage
3. Verify quorum reached
4. Set final status (Succeeded/Defeated)

**Example**:
```typescript
// Can be called by anyone when voting ends
await finalizeProposal(program, creator, proposalId);
```

### 4. **Error Codes** (10 new errors added)

| Code | Error | Description |
|------|-------|-------------|
| 6025 | GovernanceNotEnabled | Governance disabled for creator |
| 6026 | InsufficientVotingPower | Can't create proposal (need Gold) |
| 6027 | InvalidVotingPeriod | Period outside allowed range |
| 6028 | InvalidQuorum | Quorum not between 1-100% |
| 6029 | VotingNotActive | Can't vote on inactive proposal |
| 6030 | VotingStillActive | Can't finalize yet |
| 6031 | ProposalNotActive | Proposal not in Active status |
| 6032 | InvalidProposal | Proposal validation failed |
| 6033 | AlreadyVoted | One vote per proposal |

## 🎯 Key Features

### 1. Tier-Based Voting Power

```
Gold Member Vote = 5x power
Silver Member Vote = 3x power
Bronze Member Vote = 1x power

Example Community:
- 10 Bronze members = 10 total power
- 5 Silver members = 15 total power
- 2 Gold members = 10 total power
Total possible power = 35
```

### 2. Quorum System

```
Proposal requires 10% quorum
Total possible power: 35
Minimum participation needed: 3.5 power

If 1 Gold (5) + 1 Silver (3) vote = 8 power
8 / 35 = 22.9% participation ✅ Quorum reached
```

### 3. Result Calculation

```
Votes For: 15 power
Votes Against: 8 power
Votes Abstain: 2 power

Total participation: 25 power / 35 = 71.4% ✅
Quorum (10%): ✅ Reached
More For than Against: ✅ 15 > 8

Result: SUCCEEDED
```

### 4. Proposal Lifecycle

```
[Created] → Active
    ↓
Members cast weighted votes
    ↓
Voting period ends
    ↓
Finalize (permissionless)
    ↓
[Succeeded] or [Defeated]
```

## 💻 Frontend API Integration

### Complete Query System

```typescript
// 1. Get all proposals
const proposals = await getCreatorProposals(program, creator, {
  status: "active",
  category: "pricingChange",
});

// 2. Check if user voted
const { hasVoted, vote } = await hasUserVoted(
  program,
  proposalPda,
  userPubkey
);

// 3. Get governance stats
const stats = await getGovernanceStats(program, creator);
// Returns: totalProposals, activeProposals, totalVotesCast, etc.

// 4. Get proposal details with votes
const details = await getProposalDetails(program, proposalPda);
// Returns: proposal + all votes + calculated percentages
```

### React Dashboard Example

```typescript
function GovernanceDashboard({ creator }) {
  const [proposals, setProposals] = useState([]);
  const [membership, setMembership] = useState(null);

  // Load data
  useEffect(() => {
    loadProposals();
    loadMembership();
  }, [creator]);

  // Display voting power
  const votingPower = membership?.tier === "gold" ? 5 :
                      membership?.tier === "silver" ? 3 : 1;

  return (
    <div>
      <h1>Community Governance</h1>
      <p>Your Voting Power: {votingPower}x</p>

      {proposals.map((proposal) => (
        <ProposalCard
          key={proposal.id}
          proposal={proposal}
          onVote={(choice) => castVote(..., choice)}
        />
      ))}
    </div>
  );
}
```

### Automated Finalization Bot

```typescript
async function governanceBot(program: Program) {
  // Query active proposals
  const proposals = await program.account.proposal.all([
    { memcmp: { offset: STATUS_OFFSET, bytes: bs58.encode([1]) } }
  ]);

  const now = Math.floor(Date.now() / 1000);

  for (const proposal of proposals) {
    if (now >= proposal.account.votingEnd.toNumber()) {
      await finalizeProposal(program, proposal.account.creator, proposal.account.proposalId);
      console.log(`Finalized proposal #${proposal.account.proposalId}`);
    }
  }
}

// Run every hour
setInterval(() => governanceBot(program), 60 * 60 * 1000);
```

## 📊 Voting Power Distribution

### Example Community

```
Community: 100 members total

Tier Distribution:
- Bronze: 70 members × 1 = 70 power (40%)
- Silver: 20 members × 3 = 60 power (34%)
- Gold: 10 members × 5 = 50 power (28%)

Total Voting Power: 180

Gold members have:
- 10% of population
- 28% of voting power
- 2.8x representation multiplier
```

### Participation Scenarios

#### Scenario 1: High Gold Participation
```
Votes: 8 Gold (40 power) + 5 Silver (15 power) = 55 power
Participation: 55/180 = 30.6% ✅ Quorum easily reached
```

#### Scenario 2: Bronze Only
```
Votes: 30 Bronze (30 power)
Participation: 30/180 = 16.7% ✅ Quorum reached (if >10%)
```

#### Scenario 3: Low Turnout
```
Votes: 2 Gold (10 power) + 1 Silver (3 power) = 13 power
Participation: 13/180 = 7.2% ❌ Quorum not reached (if 10% required)
```

## 🔐 Security Features

### 1. Membership Validation
```rust
require!(
    voter_membership.is_valid(current_time),
    ErrorCode::MembershipExpired
);
```

### 2. Voting Power Checks
```rust
require!(
    proposer_power >= governance_config.min_proposer_power,
    ErrorCode::InsufficientVotingPower
);
```

### 3. One Vote Per Proposal
```rust
// Vote PDA: [b"vote", proposal, voter]
// Attempting to vote twice fails on PDA init
```

### 4. Time Validation
```rust
require!(
    proposal.is_active(current_time),
    ErrorCode::VotingNotActive
);
```

### 5. Status Guards
```rust
constraint = proposal.status == ProposalStatus::Active
```

## 🎓 Usage Patterns

### Pattern 1: Simple Majority Vote
```
Quorum: 10%
Duration: 7 days
Result: votes_for > votes_against
Use case: General community decisions
```

### Pattern 2: High Quorum Vote
```
Quorum: 30%
Duration: 14 days
Result: votes_for > votes_against + high participation
Use case: Major changes (pricing, platform upgrades)
```

### Pattern 3: Signal Vote
```
Quorum: 5%
Duration: 3 days
Result: Quick community sentiment check
Use case: Gauging interest, informal polls
```

## 📈 Integration with Sections 1 & 2

### Governance + Memberships (Section 1)
```typescript
// Voting power comes from membership tier
const membership = await program.account.membership.fetch(membershipPda);
const votingPower = membership.voting_power();  // 1, 3, or 5

// Only valid, non-expired members can vote
if (membership.is_valid(currentTime)) {
  await castVote(...);
}
```

### Governance + Payments (Section 2)
```typescript
// Potential: Proposal deposits (future feature)
// Proposer stakes USDC, refunded if passes, forfeited if defeated

// Treasury allocation proposals
// Community votes on how to spend accumulated platform fees
```

## 📚 Account PDAs

```
GovernanceConfig: [b"governance", creator_pubkey]
Proposal: [b"proposal", creator_pubkey, proposal_id_bytes]
Vote: [b"vote", proposal_pubkey, voter_pubkey]
```

## 🧪 Testing Scenarios

### Test 1: Proposal Creation
- ✅ Gold member creates proposal
- ❌ Bronze member attempts (insufficient power)
- ❌ Expired membership attempts

### Test 2: Voting
- ✅ Members vote with correct power (1x, 3x, 5x)
- ❌ Same member votes twice
- ❌ Vote on inactive proposal

### Test 3: Finalization
- ✅ Quorum reached + more for = Succeeded
- ✅ Quorum reached + more against = Defeated
- ✅ Quorum not reached = Defeated
- ❌ Finalize before voting ends

### Test 4: Concurrent Proposals
- ✅ Multiple active proposals
- ✅ Members vote on multiple proposals
- ✅ Independent vote tallies

## 💡 Advanced Features (Future)

### Proposal Deposits
```rust
// Require USDC stake to create proposal
// Refunded if succeeds, forfeited if defeated
// Prevents spam proposals
```

### Delegated Voting
```rust
// Members delegate voting power to trusted voters
// Increases participation without direct involvement
```

### Proposal Execution
```rust
// Automatically execute on-chain actions
// e.g., Update pricing, modify parameters
```

### Voting Periods
```rust
// Delay between creation and voting start
// Gives time for discussion and consideration
```

## ✨ Summary

**Section 3 is COMPLETE** with:
- ✅ On-chain governance system
- ✅ Tier-based voting power (1x, 3x, 5x)
- ✅ Proposal creation with categories
- ✅ Weighted voting mechanism
- ✅ Automatic result calculation
- ✅ Quorum validation
- ✅ Permissionless finalization
- ✅ Complete frontend API
- ✅ React component examples
- ✅ Query helpers and utilities
- ✅ Automated bot examples

**Integration Points**:
- Uses membership tiers from Section 1 for voting power
- Ready for payment integration from Section 2 (deposits, treasury)
- Frontend-ready with complete TypeScript examples

**Ready for**: Frontend development (Section 4) and production deployment!

---

**Next Steps**: Build Next.js/React frontend to tie all three sections together with wallet integration, UI components, and user flows.
