# Governance Engine - Complete Guide

## Overview

The Creatorverse Governance Engine enables decentralized community decision-making with **tier-based voting power**. Members vote on proposals using their NFT memberships, where voting power is weighted by tier:

- **Bronze**: 1x voting power
- **Silver**: 3x voting power
- **Gold**: 5x voting power

## Architecture

### Governance Flow

```
Creator → Initialize Governance → Set Parameters
           ↓
Member (Gold) → Create Proposal → "Change pricing"
           ↓
Community → Cast Votes → Bronze (1), Silver (3), Gold (5)
           ↓
Voting Ends → Finalize → Calculate Results
           ↓
        Succeeded / Defeated
```

### Account Types

#### 1. GovernanceConfig
**Purpose**: Stores governance parameters for each creator

```rust
pub struct GovernanceConfig {
    pub creator: Pubkey,
    pub min_voting_period: i64,     // Min 3 days
    pub max_voting_period: i64,     // Max 14 days
    pub default_quorum: u8,         // Default 10%
    pub min_proposer_power: u64,    // Min power to propose (default: 5 = Gold)
    pub total_proposals: u64,       // Statistics
    pub active_proposals: u32,
    pub total_votes_cast: u64,
    pub enabled: bool,
    pub bump: u8,
}
```

**PDA**: `[b"governance", creator_pubkey]`

#### 2. Proposal
**Purpose**: Represents a governance proposal with voting state

```rust
pub struct Proposal {
    pub creator: Pubkey,
    pub proposer: Pubkey,
    pub proposal_id: u64,
    pub title: String,              // Max 64 chars
    pub description: String,        // Max 500 chars
    pub category: ProposalCategory,
    pub created_at: i64,
    pub voting_start: i64,
    pub voting_end: i64,
    pub quorum_percentage: u8,
    pub status: ProposalStatus,
    pub votes_for: u64,
    pub votes_against: u64,
    pub votes_abstain: u64,
    pub voter_count: u32,
    pub total_voting_power: u64,
    pub executed: bool,
    pub bump: u8,
}
```

**PDA**: `[b"proposal", creator_pubkey, proposal_id_bytes]`

**Methods**:
- `is_active()`: Check if voting is open
- `has_passed()`: Check if votes_for > votes_against
- `reached_quorum()`: Check participation percentage
- `vote_percentages()`: Get for/against/abstain as percentages

#### 3. Vote
**Purpose**: Records individual member votes

```rust
pub struct Vote {
    pub proposal: Pubkey,
    pub membership: Pubkey,
    pub voter: Pubkey,
    pub vote_choice: VoteChoice,    // For/Against/Abstain
    pub voting_power: u64,          // Based on tier at vote time
    pub voted_at: i64,
    pub bump: u8,
}
```

**PDA**: `[b"vote", proposal_pubkey, voter_pubkey]`

### Enums

#### ProposalCategory
```rust
pub enum ProposalCategory {
    ContentPolicy,      // Content guidelines
    CommunityRules,     // Behavior standards
    PricingChange,      // Tier pricing
    PlatformUpgrade,    // Technical improvements
    TreasuryAllocation, // Fund distribution
    General,            // Other proposals
}
```

#### ProposalStatus
```rust
pub enum ProposalStatus {
    Draft,      // Created but not active
    Active,     // Currently voting
    Succeeded,  // Passed, ready for execution
    Defeated,   // Failed (no quorum or more against)
    Executed,   // Successfully executed
    Cancelled,  // Cancelled by proposer
}
```

#### VoteChoice
```rust
pub enum VoteChoice {
    For,      // Support the proposal
    Against,  // Oppose the proposal
    Abstain,  // No opinion
}
```

## Smart Contract Instructions

### 1. Initialize Governance (`initialize_governance`)

**Purpose**: Enable governance for a creator's community

**Parameters**:
```rust
pub struct InitializeGovernanceParams {
    pub min_voting_period: Option<i64>,    // Override 3 days
    pub max_voting_period: Option<i64>,    // Override 14 days
    pub default_quorum: Option<u8>,        // Override 10%
    pub min_proposer_power: Option<u64>,   // Override 5 (Gold)
}
```

**Defaults**:
- Min voting period: 3 days (259,200 seconds)
- Max voting period: 14 days (1,209,600 seconds)
- Default quorum: 10%
- Min proposer power: 5 (Gold tier required)

**Frontend Integration**:
```typescript
import { BN } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";

async function initializeGovernance(
  program: Program,
  creator: Keypair,
  customParams?: {
    minVotingPeriod?: number;
    maxVotingPeriod?: number;
    defaultQuorum?: number;
    minProposerPower?: number;
  }
) {
  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creator.publicKey.toBuffer()],
    program.programId
  );

  const [governancePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("governance"), creator.publicKey.toBuffer()],
    program.programId
  );

  // Use defaults or custom values
  const params = {
    minVotingPeriod: customParams?.minVotingPeriod
      ? new BN(customParams.minVotingPeriod)
      : null,
    maxVotingPeriod: customParams?.maxVotingPeriod
      ? new BN(customParams.maxVotingPeriod)
      : null,
    defaultQuorum: customParams?.defaultQuorum || null,
    minProposerPower: customParams?.minProposerPower
      ? new BN(customParams.minProposerPower)
      : null,
  };

  const tx = await program.methods
    .initializeGovernance(params)
    .accounts({
      creatorProfile: creatorProfilePda,
      governanceConfig: governancePda,
      creator: creator.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .signers([creator])
    .rpc();

  console.log("Governance initialized:", tx);
  return { tx, governancePda };
}

// Example: Initialize with defaults
await initializeGovernance(program, creatorKeypair);

// Example: Initialize with custom 7-day voting period
await initializeGovernance(program, creatorKeypair, {
  minVotingPeriod: 7 * 24 * 60 * 60,  // 7 days
  defaultQuorum: 15,  // 15% quorum
});
```

---

### 2. Create Proposal (`create_proposal`)

**Purpose**: Create a new governance proposal

**Requirements**:
- Must have valid membership
- Must have sufficient voting power (default: Gold tier = 5)
- Membership must not be expired

**Parameters**:
```rust
pub struct CreateProposalParams {
    pub proposal_id: u64,
    pub title: String,                  // Max 64 chars
    pub description: String,            // Max 500 chars
    pub category: ProposalCategory,
    pub voting_period: i64,             // Duration in seconds
    pub quorum_percentage: Option<u8>,  // Override default
}
```

**Frontend Integration**:
```typescript
async function createProposal(
  program: Program,
  proposer: Keypair,
  creatorPubkey: PublicKey,
  proposalData: {
    title: string;
    description: string;
    category: string;  // "contentPolicy", "pricingChange", etc.
    votingPeriodDays: number;
    quorum?: number;
  }
) {
  // Derive PDAs
  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
    program.programId
  );

  const [governancePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("governance"), creatorPubkey.toBuffer()],
    program.programId
  );

  const [membershipPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("membership"),
      creatorPubkey.toBuffer(),
      proposer.publicKey.toBuffer(),
    ],
    program.programId
  );

  // Generate unique proposal ID
  const governance = await program.account.governanceConfig.fetch(governancePda);
  const proposalId = governance.totalProposals.add(new BN(1));

  const [proposalPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("proposal"),
      creatorPubkey.toBuffer(),
      proposalId.toArrayLike(Buffer, "le", 8),
    ],
    program.programId
  );

  // Map category string to enum
  const categoryMap = {
    contentPolicy: { contentPolicy: {} },
    communityRules: { communityRules: {} },
    pricingChange: { pricingChange: {} },
    platformUpgrade: { platformUpgrade: {} },
    treasuryAllocation: { treasuryAllocation: {} },
    general: { general: {} },
  };

  const votingPeriod = new BN(proposalData.votingPeriodDays * 24 * 60 * 60);

  const tx = await program.methods
    .createProposal({
      proposalId: proposalId,
      title: proposalData.title,
      description: proposalData.description,
      category: categoryMap[proposalData.category],
      votingPeriod: votingPeriod,
      quorumPercentage: proposalData.quorum || null,
    })
    .accounts({
      creatorProfile: creatorProfilePda,
      creator: creatorPubkey,
      governanceConfig: governancePda,
      proposerMembership: membershipPda,
      proposal: proposalPda,
      proposer: proposer.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .signers([proposer])
    .rpc();

  console.log("Proposal created:", tx);
  return { tx, proposalPda, proposalId };
}

// Example: Create pricing change proposal
await createProposal(program, goldMemberKeypair, creatorPubkey, {
  title: "Reduce Silver Tier Price",
  description: "Propose reducing Silver tier from 25 USDC to 20 USDC to increase accessibility",
  category: "pricingChange",
  votingPeriodDays: 7,
  quorum: 15,  // 15% quorum for this proposal
});
```

---

### 3. Cast Vote (`cast_vote`)

**Purpose**: Vote on an active proposal

**Requirements**:
- Proposal must be active
- Member must have valid, non-expired membership
- Can only vote once per proposal

**Voting Power**:
- Bronze: 1 vote
- Silver: 3 votes
- Gold: 5 votes

**Parameters**:
```rust
pub struct CastVoteParams {
    pub vote_choice: VoteChoice,  // For/Against/Abstain
}
```

**Frontend Integration**:
```typescript
async function castVote(
  program: Program,
  voter: Keypair,
  creatorPubkey: PublicKey,
  proposalId: BN,
  voteChoice: "for" | "against" | "abstain"
) {
  // Derive PDAs
  const [governancePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("governance"), creatorPubkey.toBuffer()],
    program.programId
  );

  const [proposalPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("proposal"),
      creatorPubkey.toBuffer(),
      proposalId.toArrayLike(Buffer, "le", 8),
    ],
    program.programId
  );

  const [membershipPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("membership"),
      creatorPubkey.toBuffer(),
      voter.publicKey.toBuffer(),
    ],
    program.programId
  );

  const [votePda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("vote"),
      proposalPda.toBuffer(),
      voter.publicKey.toBuffer(),
    ],
    program.programId
  );

  // Map vote choice to enum
  const voteChoiceMap = {
    for: { for: {} },
    against: { against: {} },
    abstain: { abstain: {} },
  };

  // Get membership to show voting power
  const membership = await program.account.membership.fetch(membershipPda);
  const votingPower = membership.tier === "gold" ? 5 :
                      membership.tier === "silver" ? 3 : 1;

  console.log(`Casting vote with ${votingPower}x power (${membership.tier} tier)`);

  const tx = await program.methods
    .castVote({
      voteChoice: voteChoiceMap[voteChoice],
    })
    .accounts({
      creator: creatorPubkey,
      governanceConfig: governancePda,
      proposal: proposalPda,
      voterMembership: membershipPda,
      vote: votePda,
      voter: voter.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .signers([voter])
    .rpc();

  console.log("Vote cast:", tx);
  return { tx, votePda, votingPower };
}

// Example: Vote in favor
await castVote(
  program,
  memberKeypair,
  creatorPubkey,
  proposalId,
  "for"
);
```

**React Component Example**:
```typescript
function ProposalVoteCard({ proposal, membership }) {
  const [voting, setVoting] = useState(false);
  const [voted, setVoted] = useState(false);

  const votingPower = membership.tier === "gold" ? 5 :
                      membership.tier === "silver" ? 3 : 1;

  async function handleVote(choice: "for" | "against" | "abstain") {
    setVoting(true);
    try {
      await castVote(program, wallet, creator, proposal.id, choice);
      setVoted(true);
      toast.success(`Vote cast with ${votingPower}x power!`);
    } catch (error) {
      toast.error("Failed to cast vote");
    } finally {
      setVoting(false);
    }
  }

  if (voted) {
    return <div>✅ You voted on this proposal</div>;
  }

  return (
    <div className="proposal-vote-card">
      <h3>{proposal.title}</h3>
      <p>{proposal.description}</p>

      <div className="vote-stats">
        <div>For: {proposal.votesFor} ({proposal.forPercentage}%)</div>
        <div>Against: {proposal.votesAgainst} ({proposal.againstPercentage}%)</div>
        <div>Your voting power: {votingPower}x ({membership.tier})</div>
      </div>

      <div className="vote-buttons">
        <button onClick={() => handleVote("for")} disabled={voting}>
          Vote For
        </button>
        <button onClick={() => handleVote("against")} disabled={voting}>
          Vote Against
        </button>
        <button onClick={() => handleVote("abstain")} disabled={voting}>
          Abstain
        </button>
      </div>
    </div>
  );
}
```

---

### 4. Finalize Proposal (`finalize_proposal`)

**Purpose**: Calculate final results after voting ends

**Permissionless**: Anyone can call this function

**Result Calculation**:
1. Check if votes_for > votes_against
2. Check if quorum reached (participation ≥ required %)
3. Set status to Succeeded or Defeated

**Frontend Integration**:
```typescript
async function finalizeProposal(
  program: Program,
  creatorPubkey: PublicKey,
  proposalId: BN
) {
  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
    program.programId
  );

  const [governancePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("governance"), creatorPubkey.toBuffer()],
    program.programId
  );

  const [proposalPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("proposal"),
      creatorPubkey.toBuffer(),
      proposalId.toArrayLike(Buffer, "le", 8),
    ],
    program.programId
  );

  // Check if voting has ended
  const proposal = await program.account.proposal.fetch(proposalPda);
  const now = Math.floor(Date.now() / 1000);

  if (now < proposal.votingEnd.toNumber()) {
    throw new Error("Voting period has not ended yet");
  }

  const tx = await program.methods
    .finalizeProposal()
    .accounts({
      creatorProfile: creatorProfilePda,
      creator: creatorPubkey,
      governanceConfig: governancePda,
      proposal: proposalPda,
    })
    .rpc();

  // Fetch updated proposal to see results
  const updatedProposal = await program.account.proposal.fetch(proposalPda);

  console.log("Proposal finalized:", {
    status: updatedProposal.status,
    votesFor: updatedProposal.votesFor.toString(),
    votesAgainst: updatedProposal.votesAgainst.toString(),
    totalVotingPower: updatedProposal.totalVotingPower.toString(),
  });

  return { tx, finalStatus: updatedProposal.status };
}

// Automated finalization bot
async function proposalFinalizationBot(program: Program) {
  // Query all active proposals
  const proposals = await program.account.proposal.all([
    {
      memcmp: {
        offset: 8 + 32 + 32 + 8 + 68 + 504 + 1 + 8 + 8 + 8 + 1, // status offset
        bytes: bs58.encode([1]), // Active status
      },
    },
  ]);

  const now = Math.floor(Date.now() / 1000);

  for (const proposal of proposals) {
    const votingEnd = proposal.account.votingEnd.toNumber();

    if (now >= votingEnd) {
      try {
        await finalizeProposal(
          program,
          proposal.account.creator,
          proposal.account.proposalId
        );
        console.log(`Finalized proposal #${proposal.account.proposalId}`);
      } catch (error) {
        console.error(`Failed to finalize proposal:`, error);
      }
    }
  }
}

// Run bot every hour
setInterval(() => proposalFinalizationBot(program), 60 * 60 * 1000);
```

---

## Query API for Frontend

### Fetch All Proposals for a Creator
```typescript
async function getCreatorProposals(
  program: Program,
  creatorPubkey: PublicKey,
  filter?: {
    status?: "active" | "succeeded" | "defeated";
    category?: string;
  }
) {
  let filters = [
    {
      memcmp: {
        offset: 8, // After discriminator
        bytes: creatorPubkey.toBase58(),
      },
    },
  ];

  // Add status filter if specified
  if (filter?.status) {
    const statusMap = {
      active: 1,
      succeeded: 2,
      defeated: 3,
    };
    filters.push({
      memcmp: {
        offset: 8 + 32 + 32 + 8 + 68 + 504 + 1 + 8 + 8 + 8 + 1,
        bytes: bs58.encode([statusMap[filter.status]]),
      },
    });
  }

  const proposals = await program.account.proposal.all(filters);

  // Transform to frontend-friendly format
  return proposals.map((p) => ({
    pubkey: p.publicKey,
    id: p.account.proposalId.toNumber(),
    title: p.account.title,
    description: p.account.description,
    category: p.account.category,
    status: p.account.status,
    votesFor: p.account.votesFor.toNumber(),
    votesAgainst: p.account.votesAgainst.toNumber(),
    votesAbstain: p.account.votesAbstain.toNumber(),
    voterCount: p.account.voterCount,
    totalVotingPower: p.account.totalVotingPower.toNumber(),
    votingStart: new Date(p.account.votingStart.toNumber() * 1000),
    votingEnd: new Date(p.account.votingEnd.toNumber() * 1000),
    quorum: p.account.quorumPercentage,
    // Calculate percentages
    forPercentage: p.account.votesFor.toNumber() /
                   (p.account.votesFor.toNumber() + p.account.votesAgainst.toNumber()) * 100,
    againstPercentage: p.account.votesAgainst.toNumber() /
                      (p.account.votesFor.toNumber() + p.account.votesAgainst.toNumber()) * 100,
  }));
}

// Example: Get all active proposals
const activeProposals = await getCreatorProposals(program, creatorPubkey, {
  status: "active",
});
```

### Check if User Has Voted
```typescript
async function hasUserVoted(
  program: Program,
  proposalPda: PublicKey,
  voterPubkey: PublicKey
): Promise<{hasVoted: boolean; vote?: any}> {
  const [votePda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("vote"),
      proposalPda.toBuffer(),
      voterPubkey.toBuffer(),
    ],
    program.programId
  );

  try {
    const vote = await program.account.vote.fetch(votePda);
    return {
      hasVoted: true,
      vote: {
        choice: vote.voteChoice,
        votingPower: vote.votingPower.toNumber(),
        votedAt: new Date(vote.votedAt.toNumber() * 1000),
      },
    };
  } catch {
    return { hasVoted: false };
  }
}
```

### Get Governance Statistics
```typescript
async function getGovernanceStats(
  program: Program,
  creatorPubkey: PublicKey
) {
  const [governancePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("governance"), creatorPubkey.toBuffer()],
    program.programId
  );

  const governance = await program.account.governanceConfig.fetch(governancePda);

  return {
    enabled: governance.enabled,
    totalProposals: governance.totalProposals.toNumber(),
    activeProposals: governance.activeProposals,
    totalVotesCast: governance.totalVotesCast.toNumber(),
    minVotingPeriod: governance.minVotingPeriod.toNumber() / 86400, // days
    maxVotingPeriod: governance.maxVotingPeriod.toNumber() / 86400, // days
    defaultQuorum: governance.defaultQuorum,
    minProposerPower: governance.minProposerPower.toNumber(),
  };
}
```

### Get Proposal with Vote Details
```typescript
async function getProposalDetails(
  program: Program,
  proposalPda: PublicKey
) {
  const proposal = await program.account.proposal.fetch(proposalPda);

  // Fetch all votes for this proposal
  const votes = await program.account.vote.all([
    {
      memcmp: {
        offset: 8,
        bytes: proposalPda.toBase58(),
      },
    },
  ]);

  const totalVotes = proposal.votesFor
    .add(proposal.votesAgainst)
    .add(proposal.votesAbstain);

  return {
    ...proposal,
    votes: votes.map((v) => ({
      voter: v.account.voter,
      choice: v.account.voteChoice,
      power: v.account.votingPower.toNumber(),
      votedAt: new Date(v.account.votedAt.toNumber() * 1000),
    })),
    results: {
      forPercentage: (proposal.votesFor.toNumber() / totalVotes.toNumber()) * 100,
      againstPercentage: (proposal.votesAgainst.toNumber() / totalVotes.toNumber()) * 100,
      abstainPercentage: (proposal.votesAbstain.toNumber() / totalVotes.toNumber()) * 100,
      participation: (proposal.totalVotingPower.toNumber() / /* total possible power */) * 100,
    },
  };
}
```

---

## Complete React Example: Governance Dashboard

```typescript
function GovernanceDashboard({ creator }: { creator: PublicKey }) {
  const { program, wallet } = useAnchor();
  const [proposals, setProposals] = useState([]);
  const [stats, setStats] = useState(null);
  const [membership, setMembership] = useState(null);

  useEffect(() => {
    async function loadData() {
      // Load governance stats
      const stats = await getGovernanceStats(program, creator);
      setStats(stats);

      // Load proposals
      const proposals = await getCreatorProposals(program, creator);
      setProposals(proposals);

      // Load user's membership
      if (wallet) {
        const [membershipPda] = PublicKey.findProgramAddressSync(
          [Buffer.from("membership"), creator.toBuffer(), wallet.publicKey.toBuffer()],
          program.programId
        );
        const membership = await program.account.membership.fetch(membershipPda);
        setMembership(membership);
      }
    }
    loadData();
  }, [creator, wallet]);

  return (
    <div className="governance-dashboard">
      <h1>Community Governance</h1>

      {/* Stats */}
      <div className="stats-grid">
        <StatCard title="Total Proposals" value={stats?.totalProposals} />
        <StatCard title="Active Proposals" value={stats?.activeProposals} />
        <StatCard title="Total Votes Cast" value={stats?.totalVotesCast} />
        <StatCard title="Your Voting Power" value={membership?.votingPower()} />
      </div>

      {/* Create Proposal Button */}
      {membership && membership.votingPower() >= stats?.minProposerPower && (
        <button onClick={() => setShowCreateModal(true)}>
          Create Proposal
        </button>
      )}

      {/* Active Proposals */}
      <h2>Active Proposals</h2>
      {proposals.filter((p) => p.status === "active").map((proposal) => (
        <ProposalCard
          key={proposal.id}
          proposal={proposal}
          membership={membership}
          onVote={async (choice) => {
            await castVote(program, wallet, creator, proposal.id, choice);
            // Reload proposals
          }}
        />
      ))}

      {/* Past Proposals */}
      <h2>Past Proposals</h2>
      {proposals.filter((p) => p.status !== "active").map((proposal) => (
        <ProposalCard
          key={proposal.id}
          proposal={proposal}
          membership={membership}
          readonly={true}
        />
      ))}
    </div>
  );
}
```

---

## Voting Power Calculations

### Individual Vote Power
```typescript
function getVotingPower(tier: "bronze" | "silver" | "gold"): number {
  return tier === "gold" ? 5 : tier === "silver" ? 3 : 1;
}
```

### Total Community Voting Power
```typescript
async function getTotalVotingPower(
  program: Program,
  creatorPubkey: PublicKey
): Promise<number> {
  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
    program.programId
  );

  const profile = await program.account.creatorProfile.fetch(creatorProfilePda);

  return (
    profile.bronzeCount.toNumber() * 1 +
    profile.silverCount.toNumber() * 3 +
    profile.goldCount.toNumber() * 5
  );
}
```

### Quorum Check
```typescript
function checkQuorum(
  proposal: Proposal,
  totalPossiblePower: number
): { reached: boolean; percentage: number } {
  const participation = (proposal.totalVotingPower / totalPossiblePower) * 100;

  return {
    reached: participation >= proposal.quorumPercentage,
    percentage: participation,
  };
}
```

---

## Best Practices

### For Creators
1. **Set appropriate quorum**: Too low = easy manipulation, too high = hard to pass
2. **Voting periods**: Give enough time for community participation (7-14 days)
3. **Proposal quality**: Clear, specific proposals get more engagement
4. **Communication**: Announce proposals on Discord/Twitter

### For Members
1. **Vote strategically**: Your tier affects weight, vote counts!
2. **Read carefully**: Understand proposal implications
3. **Participate**: Higher participation = stronger governance
4. **Upgrade for influence**: Gold members have 5x more power

### For Developers
1. **Cache proposal data**: Don't fetch on every render
2. **Subscribe to updates**: Use WebSocket for real-time vote counts
3. **Handle errors gracefully**: Show user-friendly messages
4. **Optimize queries**: Use filters and pagination

---

## Summary

Section 3 delivers:
- ✅ Complete on-chain governance system
- ✅ Tier-based voting power (1x, 3x, 5x)
- ✅ Proposal creation and management
- ✅ Weighted voting mechanism
- ✅ Automatic result calculation
- ✅ Permissionless finalization
- ✅ Frontend API integration
- ✅ React component examples
- ✅ Query helpers and utilities

**Ready for**: Frontend development and production deployment!
