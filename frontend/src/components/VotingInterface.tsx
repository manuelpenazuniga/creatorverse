/**
 * Voting Interface Component
 *
 * Provides complete governance interaction:
 * - View all proposals with filtering
 * - Create new proposals (Gold tier only)
 * - Cast weighted votes based on membership tier
 * - Real-time vote tallies and status
 */

import { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey, SystemProgram } from '@solana/web3.js';
import { BN } from '@coral-xyz/anchor';
import { useAnchorProgram } from '../contexts/AnchorProvider';
import toast from 'react-hot-toast';

interface VotingInterfaceProps {
  creatorPubkey: PublicKey;
}

export function VotingInterface({ creatorPubkey }: VotingInterfaceProps) {
  const { program, programId } = useAnchorProgram();
  const { publicKey } = useWallet();

  const [proposals, setProposals] = useState<any[]>([]);
  const [membership, setMembership] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'passed' | 'rejected'>('active');

  useEffect(() => {
    loadProposalsAndMembership();
  }, [program, publicKey, creatorPubkey]);

  /**
   * Load all proposals and user's membership
   */
  async function loadProposalsAndMembership() {
    if (!program) return;

    try {
      // Fetch all proposals for this creator
      const proposalAccounts = await program.account.proposal.all([
        {
          memcmp: {
            offset: 8, // After discriminator
            bytes: creatorPubkey.toBase58(),
          },
        },
      ]);

      setProposals(proposalAccounts);

      // Fetch user's membership if connected
      if (publicKey) {
        const [membershipPda] = PublicKey.findProgramAddressSync(
          [
            Buffer.from('membership'),
            creatorPubkey.toBuffer(),
            publicKey.toBuffer(),
          ],
          programId
        );

        try {
          const membershipData = await program.account.membership.fetch(membershipPda);
          setMembership(membershipData);
        } catch (error) {
          setMembership(null);
        }
      }
    } catch (error) {
      console.error('Error loading proposals:', error);
      toast.error('Failed to load proposals');
    } finally {
      setLoading(false);
    }
  }

  /**
   * Cast a vote on a proposal
   */
  async function castVote(proposalId: number, voteChoice: 'for' | 'against' | 'abstain') {
    if (!program || !publicKey || !membership) {
      toast.error('Please connect wallet and have an active membership');
      return;
    }

    try {
      const [proposalPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('proposal'),
          creatorPubkey.toBuffer(),
          Buffer.from(new Uint8Array(new BigUint64Array([BigInt(proposalId)]).buffer)),
        ],
        programId
      );

      const [membershipPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('membership'),
          creatorPubkey.toBuffer(),
          publicKey.toBuffer(),
        ],
        programId
      );

      const [votePda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('vote'),
          proposalPda.toBuffer(),
          publicKey.toBuffer(),
        ],
        programId
      );

      const [governanceConfigPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('governance'),
          creatorPubkey.toBuffer(),
        ],
        programId
      );

      // Convert vote choice to enum format
      const voteChoiceEnum = {
        [voteChoice]: {},
      };

      const tx = await program.methods
        .castVote({
          voteChoice: voteChoiceEnum,
        })
        .accounts({
          governanceConfig: governanceConfigPda,
          proposal: proposalPda,
          vote: votePda,
          membership: membershipPda,
          voter: publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      console.log('Vote cast:', tx);
      toast.success('Vote cast successfully!');

      // Reload proposals to show updated tallies
      await loadProposalsAndMembership();
    } catch (error: any) {
      console.error('Error casting vote:', error);

      if (error.message.includes('AlreadyVoted')) {
        toast.error('You have already voted on this proposal');
      } else if (error.message.includes('ProposalNotActive')) {
        toast.error('This proposal is no longer active');
      } else if (error.message.includes('MembershipExpired')) {
        toast.error('Your membership has expired');
      } else {
        toast.error('Failed to cast vote');
      }
    }
  }

  /**
   * Finalize a proposal (permissionless)
   */
  async function finalizeProposal(proposalId: number) {
    if (!program || !publicKey) {
      toast.error('Please connect your wallet');
      return;
    }

    try {
      const [proposalPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('proposal'),
          creatorPubkey.toBuffer(),
          Buffer.from(new Uint8Array(new BigUint64Array([BigInt(proposalId)]).buffer)),
        ],
        programId
      );

      const [governanceConfigPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('governance'),
          creatorPubkey.toBuffer(),
        ],
        programId
      );

      const [creatorProfilePda] = PublicKey.findProgramAddressSync(
        [Buffer.from('creator'), creatorPubkey.toBuffer()],
        programId
      );

      const tx = await program.methods
        .finalizeProposal()
        .accounts({
          governanceConfig: governanceConfigPda,
          creatorProfile: creatorProfilePda,
          proposal: proposalPda,
          finalizer: publicKey,
        })
        .rpc();

      console.log('Proposal finalized:', tx);
      toast.success('Proposal finalized!');

      await loadProposalsAndMembership();
    } catch (error: any) {
      console.error('Error finalizing proposal:', error);

      if (error.message.includes('VotingStillActive')) {
        toast.error('Voting period has not ended yet');
      } else if (error.message.includes('ProposalAlreadyFinalized')) {
        toast.error('Proposal has already been finalized');
      } else {
        toast.error('Failed to finalize proposal');
      }
    }
  }

  // Filter proposals based on selected filter
  const filteredProposals = proposals.filter((p) => {
    const status = Object.keys(p.account.status)[0];

    if (filter === 'all') return true;
    if (filter === 'active') return status === 'active';
    if (filter === 'passed') return status === 'passed';
    if (filter === 'rejected') return status === 'rejected';

    return true;
  });

  // Calculate voting power display
  const votingPower = membership ? getTierVotingPower(membership.tier) : 0;

  if (loading) {
    return (
      <div className="voting-interface loading">
        <div className="spinner"></div>
        <p>Loading proposals...</p>
      </div>
    );
  }

  return (
    <div className="voting-interface">
      {/* Header */}
      <div className="voting-header">
        <div className="header-left">
          <h2>Governance Proposals</h2>
          <p className="subtitle">
            {membership
              ? `Your voting power: ${votingPower}x`
              : 'Connect wallet to participate'}
          </p>
        </div>

        <div className="header-right">
          {membership && getTierName(membership.tier) === 'Gold' && (
            <button
              className="btn-create-proposal"
              onClick={() => setShowCreateModal(true)}
            >
              + Create Proposal
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="voting-filters">
        {(['all', 'active', 'passed', 'rejected'] as const).map((f) => (
          <button
            key={f}
            className={`filter-btn ${filter === f ? 'active' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* Proposals List */}
      <div className="proposals-list">
        {filteredProposals.length === 0 ? (
          <div className="no-proposals">
            <p>No proposals found</p>
          </div>
        ) : (
          filteredProposals.map((proposalAccount) => (
            <ProposalCard
              key={proposalAccount.publicKey.toString()}
              proposal={proposalAccount.account}
              proposalId={proposalAccount.account.proposalId}
              membership={membership}
              votingPower={votingPower}
              onVote={castVote}
              onFinalize={finalizeProposal}
            />
          ))
        )}
      </div>

      {/* Create Proposal Modal */}
      {showCreateModal && (
        <CreateProposalModal
          creatorPubkey={creatorPubkey}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadProposalsAndMembership();
          }}
        />
      )}
    </div>
  );
}

/**
 * Proposal Card Component
 */
interface ProposalCardProps {
  proposal: any;
  proposalId: number;
  membership: any;
  votingPower: number;
  onVote: (proposalId: number, choice: 'for' | 'against' | 'abstain') => void;
  onFinalize: (proposalId: number) => void;
}

function ProposalCard({
  proposal,
  proposalId,
  membership,
  votingPower,
  onVote,
  onFinalize,
}: ProposalCardProps) {
  const status = Object.keys(proposal.status)[0];
  const category = Object.keys(proposal.category)[0];

  const totalVotes = proposal.votesFor + proposal.votesAgainst + proposal.votesAbstain;
  const forPercentage = totalVotes > 0 ? (proposal.votesFor / totalVotes) * 100 : 0;
  const againstPercentage = totalVotes > 0 ? (proposal.votesAgainst / totalVotes) * 100 : 0;
  const abstainPercentage = totalVotes > 0 ? (proposal.votesAbstain / totalVotes) * 100 : 0;

  const votingEndTime = new Date(proposal.votingEndTime.toNumber() * 1000);
  const isVotingActive = status === 'active' && Date.now() < votingEndTime.getTime();
  const canFinalize = status === 'active' && Date.now() >= votingEndTime.getTime();

  return (
    <div className={`proposal-card status-${status}`}>
      {/* Header */}
      <div className="proposal-header">
        <div className="proposal-title-row">
          <h3>{proposal.title}</h3>
          <span className={`status-badge ${status}`}>{status.toUpperCase()}</span>
        </div>
        <div className="proposal-meta">
          <span className="category-badge">{category}</span>
          <span className="proposal-id">#{proposalId}</span>
          <span className="voting-end">
            {isVotingActive
              ? `Ends: ${votingEndTime.toLocaleDateString()}`
              : `Ended: ${votingEndTime.toLocaleDateString()}`}
          </span>
        </div>
      </div>

      {/* Description */}
      <div className="proposal-description">
        <p>{proposal.description}</p>
      </div>

      {/* Vote Tallies */}
      <div className="vote-tallies">
        <div className="tally-row">
          <div className="tally-label">
            <span className="vote-icon for">✓</span>
            <span>For</span>
          </div>
          <div className="tally-bar">
            <div className="bar-fill for" style={{ width: `${forPercentage}%` }}></div>
          </div>
          <div className="tally-value">{proposal.votesFor.toString()}</div>
        </div>

        <div className="tally-row">
          <div className="tally-label">
            <span className="vote-icon against">✗</span>
            <span>Against</span>
          </div>
          <div className="tally-bar">
            <div className="bar-fill against" style={{ width: `${againstPercentage}%` }}></div>
          </div>
          <div className="tally-value">{proposal.votesAgainst.toString()}</div>
        </div>

        <div className="tally-row">
          <div className="tally-label">
            <span className="vote-icon abstain">–</span>
            <span>Abstain</span>
          </div>
          <div className="tally-bar">
            <div className="bar-fill abstain" style={{ width: `${abstainPercentage}%` }}></div>
          </div>
          <div className="tally-value">{proposal.votesAbstain.toString()}</div>
        </div>
      </div>

      {/* Voting Actions */}
      {membership && isVotingActive && (
        <div className="voting-actions">
          <button
            className="vote-btn for"
            onClick={() => onVote(proposalId, 'for')}
          >
            Vote For ({votingPower}x)
          </button>
          <button
            className="vote-btn against"
            onClick={() => onVote(proposalId, 'against')}
          >
            Vote Against ({votingPower}x)
          </button>
          <button
            className="vote-btn abstain"
            onClick={() => onVote(proposalId, 'abstain')}
          >
            Abstain ({votingPower}x)
          </button>
        </div>
      )}

      {/* Finalize Action */}
      {canFinalize && (
        <div className="finalize-action">
          <button className="btn-finalize" onClick={() => onFinalize(proposalId)}>
            Finalize Proposal
          </button>
          <p className="finalize-note">
            Voting has ended. Anyone can finalize this proposal.
          </p>
        </div>
      )}

      {/* No Membership Message */}
      {!membership && isVotingActive && (
        <div className="no-membership-message">
          <p>Connect wallet and purchase membership to vote</p>
        </div>
      )}
    </div>
  );
}

/**
 * Create Proposal Modal
 */
interface CreateProposalModalProps {
  creatorPubkey: PublicKey;
  onClose: () => void;
  onSuccess: () => void;
}

function CreateProposalModal({ creatorPubkey, onClose, onSuccess }: CreateProposalModalProps) {
  const { program, programId } = useAnchorProgram();
  const { publicKey } = useWallet();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('content');
  const [votingDuration, setVotingDuration] = useState(7); // days
  const [quorumPercentage, setQuorumPercentage] = useState(20);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (!program || !publicKey) return;

    if (!title || !description) {
      toast.error('Please fill in all fields');
      return;
    }

    setSubmitting(true);

    try {
      const [governanceConfigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from('governance'), creatorPubkey.toBuffer()],
        programId
      );

      const [membershipPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('membership'),
          creatorPubkey.toBuffer(),
          publicKey.toBuffer(),
        ],
        programId
      );

      // Fetch governance config to get next proposal ID
      const governanceConfig = await program.account.governanceConfig.fetch(governanceConfigPda);
      const proposalId = governanceConfig.proposalCount;

      const [proposalPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('proposal'),
          creatorPubkey.toBuffer(),
          Buffer.from(new Uint8Array(new BigUint64Array([BigInt(proposalId)]).buffer)),
        ],
        programId
      );

      const categoryEnum = { [category]: {} };
      const votingDurationSeconds = new BN(votingDuration * 24 * 60 * 60);

      const tx = await program.methods
        .createProposal({
          title,
          description,
          category: categoryEnum,
          votingDuration: votingDurationSeconds,
          quorumPercentage,
        })
        .accounts({
          governanceConfig: governanceConfigPda,
          proposal: proposalPda,
          membership: membershipPda,
          proposer: publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      console.log('Proposal created:', tx);
      toast.success('Proposal created successfully!');
      onSuccess();
    } catch (error: any) {
      console.error('Error creating proposal:', error);

      if (error.message.includes('InsufficientTierLevel')) {
        toast.error('Only Gold members can create proposals');
      } else {
        toast.error('Failed to create proposal');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content create-proposal-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>

        <h2>Create New Proposal</h2>

        <div className="form-group">
          <label>Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Proposal title"
            maxLength={100}
          />
        </div>

        <div className="form-group">
          <label>Description *</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detailed proposal description"
            rows={6}
            maxLength={1000}
          />
        </div>

        <div className="form-group">
          <label>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="content">Content</option>
            <option value="treasury">Treasury</option>
            <option value="governance">Governance</option>
            <option value="membership">Membership</option>
            <option value="platform">Platform</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Voting Duration (days)</label>
            <input
              type="number"
              value={votingDuration}
              onChange={(e) => setVotingDuration(parseInt(e.target.value))}
              min={1}
              max={30}
            />
          </div>

          <div className="form-group">
            <label>Quorum (%)</label>
            <input
              type="number"
              value={quorumPercentage}
              onChange={(e) => setQuorumPercentage(parseInt(e.target.value))}
              min={1}
              max={100}
            />
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary"
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? 'Creating...' : 'Create Proposal'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Helper functions
function getTierName(tier: any): string {
  return Object.keys(tier)[0].charAt(0).toUpperCase() + Object.keys(tier)[0].slice(1);
}

function getTierVotingPower(tier: any): number {
  const tierName = Object.keys(tier)[0];
  const power = { bronze: 1, silver: 3, gold: 5 };
  return power[tierName] || 1;
}

// Styles would be in global CSS
