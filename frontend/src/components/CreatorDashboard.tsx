/**
 * Creator Dashboard Component
 *
 * Central hub for creators to manage their community:
 * - Membership statistics and analytics
 * - Revenue tracking (total earnings, breakdown by tier)
 * - Content management (upload, edit, publish)
 * - Payment history and transaction logs
 * - Member list with tier distribution
 */

import { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { useAnchorProgram } from '../contexts/AnchorProvider';
import toast from 'react-hot-toast';

interface CreatorDashboardProps {
  creatorPubkey: PublicKey;
}

export function CreatorDashboard({ creatorPubkey }: CreatorDashboardProps) {
  const { program, programId } = useAnchorProgram();
  const { publicKey } = useWallet();

  const [activeTab, setActiveTab] = useState<'overview' | 'content' | 'members' | 'revenue'>('overview');
  const [creatorProfile, setCreatorProfile] = useState<any>(null);
  const [memberships, setMemberships] = useState<any[]>([]);
  const [content, setContent] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, [program, publicKey, creatorPubkey]);

  /**
   * Load all dashboard data
   */
  async function loadDashboardData() {
    if (!program) return;

    try {
      // Fetch creator profile
      const [creatorProfilePda] = PublicKey.findProgramAddressSync(
        [Buffer.from('creator'), creatorPubkey.toBuffer()],
        programId
      );

      const profileData = await program.account.creatorProfile.fetch(creatorProfilePda);
      setCreatorProfile(profileData);

      // Fetch all memberships for this creator
      const membershipAccounts = await program.account.membership.all([
        {
          memcmp: {
            offset: 8, // After discriminator
            bytes: creatorPubkey.toBase58(),
          },
        },
      ]);
      setMemberships(membershipAccounts);

      // Fetch all content for this creator
      const contentAccounts = await program.account.content.all([
        {
          memcmp: {
            offset: 8,
            bytes: creatorPubkey.toBase58(),
          },
        },
      ]);
      setContent(contentAccounts);

      // Fetch payment records
      const paymentAccounts = await program.account.paymentRecord.all();
      // Filter payments for this creator's memberships
      const creatorPayments = paymentAccounts.filter((p) => {
        const membershipMatch = membershipAccounts.find(
          (m) => m.publicKey.toString() === p.account.membership.toString()
        );
        return !!membershipMatch;
      });
      setPayments(creatorPayments);
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }

  // Calculate statistics
  const stats = calculateStats(creatorProfile, memberships, content, payments);

  if (loading) {
    return (
      <div className="creator-dashboard loading">
        <div className="spinner"></div>
        <p>Loading dashboard...</p>
      </div>
    );
  }

  if (!creatorProfile) {
    return (
      <div className="creator-dashboard error">
        <p>Creator profile not found</p>
      </div>
    );
  }

  return (
    <div className="creator-dashboard">
      {/* Header */}
      <div className="dashboard-header">
        <div className="creator-info">
          <h1>{creatorProfile.name}</h1>
          <p className="creator-bio">{creatorProfile.bio}</p>
        </div>
        <div className="creator-stats-summary">
          <div className="stat-card">
            <span className="stat-value">{stats.totalMembers}</span>
            <span className="stat-label">Total Members</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{stats.totalContent}</span>
            <span className="stat-label">Content Items</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">${stats.totalRevenue}</span>
            <span className="stat-label">Total Revenue</span>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="dashboard-tabs">
        {(['overview', 'content', 'members', 'revenue'] as const).map((tab) => (
          <button
            key={tab}
            className={`tab-btn ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="dashboard-content">
        {activeTab === 'overview' && (
          <OverviewTab
            stats={stats}
            memberships={memberships}
            content={content}
            payments={payments}
          />
        )}

        {activeTab === 'content' && (
          <ContentTab
            content={content}
            creatorPubkey={creatorPubkey}
            onContentUpdated={loadDashboardData}
          />
        )}

        {activeTab === 'members' && (
          <MembersTab memberships={memberships} stats={stats} />
        )}

        {activeTab === 'revenue' && (
          <RevenueTab payments={payments} stats={stats} />
        )}
      </div>
    </div>
  );
}

/**
 * Overview Tab - Key metrics and charts
 */
function OverviewTab({ stats, memberships, content, payments }: any) {
  return (
    <div className="overview-tab">
      {/* Tier Distribution */}
      <div className="section">
        <h3>Membership Distribution</h3>
        <div className="tier-distribution">
          <div className="tier-bar-chart">
            <div className="tier-bar bronze" style={{ width: `${stats.tierPercentages.bronze}%` }}>
              <span className="tier-label">🥉 Bronze</span>
              <span className="tier-count">{stats.tierCounts.bronze}</span>
            </div>
            <div className="tier-bar silver" style={{ width: `${stats.tierPercentages.silver}%` }}>
              <span className="tier-label">🥈 Silver</span>
              <span className="tier-count">{stats.tierCounts.silver}</span>
            </div>
            <div className="tier-bar gold" style={{ width: `${stats.tierPercentages.gold}%` }}>
              <span className="tier-label">🥇 Gold</span>
              <span className="tier-count">{stats.tierCounts.gold}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Revenue Breakdown */}
      <div className="section">
        <h3>Revenue by Tier</h3>
        <div className="revenue-breakdown">
          <div className="revenue-item">
            <span className="revenue-tier">🥉 Bronze</span>
            <span className="revenue-amount">${stats.revenueByTier.bronze}</span>
          </div>
          <div className="revenue-item">
            <span className="revenue-tier">🥈 Silver</span>
            <span className="revenue-amount">${stats.revenueByTier.silver}</span>
          </div>
          <div className="revenue-item">
            <span className="revenue-tier">🥇 Gold</span>
            <span className="revenue-amount">${stats.revenueByTier.gold}</span>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="section">
        <h3>Recent Activity</h3>
        <div className="activity-feed">
          {payments.slice(0, 5).map((payment: any, index: number) => (
            <div key={index} className="activity-item">
              <span className="activity-icon">💰</span>
              <span className="activity-text">
                Payment received: ${(payment.account.amount / 1_000_000).toFixed(2)} USDC
              </span>
              <span className="activity-time">
                {new Date(payment.account.timestamp.toNumber() * 1000).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Content Performance */}
      <div className="section">
        <h3>Top Performing Content</h3>
        <div className="content-performance">
          {content
            .sort((a: any, b: any) => b.account.viewCount - a.account.viewCount)
            .slice(0, 5)
            .map((contentItem: any, index: number) => (
              <div key={index} className="performance-item">
                <span className="performance-rank">#{index + 1}</span>
                <span className="performance-title">{contentItem.account.title}</span>
                <span className="performance-views">
                  👁 {contentItem.account.viewCount.toString()} views
                </span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Content Tab - Manage all content
 */
function ContentTab({ content, creatorPubkey, onContentUpdated }: any) {
  const [showUploadModal, setShowUploadModal] = useState(false);

  return (
    <div className="content-tab">
      <div className="content-header">
        <h3>Content Library</h3>
        <button
          className="btn-primary"
          onClick={() => setShowUploadModal(true)}
        >
          + Upload New Content
        </button>
      </div>

      <div className="content-grid">
        {content.length === 0 ? (
          <div className="empty-state">
            <p>No content uploaded yet</p>
            <button
              className="btn-primary"
              onClick={() => setShowUploadModal(true)}
            >
              Upload Your First Content
            </button>
          </div>
        ) : (
          content.map((contentItem: any, index: number) => (
            <ContentCard key={index} content={contentItem.account} />
          ))
        )}
      </div>

      {showUploadModal && (
        <ContentUploadModal
          creatorPubkey={creatorPubkey}
          onClose={() => setShowUploadModal(false)}
          onSuccess={() => {
            setShowUploadModal(false);
            onContentUpdated();
          }}
        />
      )}
    </div>
  );
}

function ContentCard({ content }: any) {
  const requiredTier = Object.keys(content.requiredTier)[0];

  return (
    <div className="content-card">
      <div className="content-card-header">
        <h4>{content.title}</h4>
        {content.isPublished ? (
          <span className="badge published">Published</span>
        ) : (
          <span className="badge draft">Draft</span>
        )}
      </div>
      <div className="content-card-body">
        <div className="content-meta">
          <span className="content-type">{content.contentType}</span>
          <span className="content-tier">
            {getTierIcon(content.requiredTier)} {requiredTier}
          </span>
        </div>
        <div className="content-stats">
          <span>👁 {content.viewCount.toString()} views</span>
        </div>
      </div>
      <div className="content-card-actions">
        <button className="btn-secondary btn-sm">Edit</button>
        <button className="btn-secondary btn-sm">
          {content.isPublished ? 'Unpublish' : 'Publish'}
        </button>
      </div>
    </div>
  );
}

/**
 * Members Tab - View all members
 */
function MembersTab({ memberships, stats }: any) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 'bronze' | 'silver' | 'gold'>('all');

  const filteredMemberships = memberships.filter((m: any) => {
    const tierName = Object.keys(m.account.tier)[0];
    const tierMatch = tierFilter === 'all' || tierName === tierFilter;
    const searchMatch =
      searchQuery === '' ||
      m.account.member.toString().toLowerCase().includes(searchQuery.toLowerCase());
    return tierMatch && searchMatch;
  });

  return (
    <div className="members-tab">
      <div className="members-header">
        <h3>Community Members</h3>
        <div className="members-filters">
          <input
            type="text"
            placeholder="Search by wallet address..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as any)}
            className="tier-filter"
          >
            <option value="all">All Tiers</option>
            <option value="bronze">Bronze</option>
            <option value="silver">Silver</option>
            <option value="gold">Gold</option>
          </select>
        </div>
      </div>

      <div className="members-list">
        <table className="members-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Tier</th>
              <th>Status</th>
              <th>Joined</th>
              <th>Renewals</th>
              <th>Expiry</th>
            </tr>
          </thead>
          <tbody>
            {filteredMemberships.map((membership: any, index: number) => (
              <MemberRow key={index} membership={membership.account} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MemberRow({ membership }: any) {
  const tierName = Object.keys(membership.tier)[0];
  const isExpired = Date.now() / 1000 > membership.expiryTime.toNumber();

  return (
    <tr className={`member-row ${isExpired ? 'expired' : 'active'}`}>
      <td className="member-address">
        {membership.member.toString().slice(0, 4)}...{membership.member.toString().slice(-4)}
      </td>
      <td className="member-tier">
        <span className={`tier-badge ${tierName}`}>
          {getTierIcon(membership.tier)} {tierName.toUpperCase()}
        </span>
      </td>
      <td className="member-status">
        <span className={`status-badge ${isExpired ? 'expired' : 'active'}`}>
          {isExpired ? 'Expired' : 'Active'}
        </span>
      </td>
      <td className="member-joined">
        {new Date(membership.joinedAt.toNumber() * 1000).toLocaleDateString()}
      </td>
      <td className="member-renewals">{membership.renewalCount}</td>
      <td className="member-expiry">
        {new Date(membership.expiryTime.toNumber() * 1000).toLocaleDateString()}
      </td>
    </tr>
  );
}

/**
 * Revenue Tab - Payment history and analytics
 */
function RevenueTab({ payments, stats }: any) {
  return (
    <div className="revenue-tab">
      <div className="revenue-summary">
        <div className="revenue-card">
          <h3>Total Revenue</h3>
          <p className="revenue-amount">${stats.totalRevenue}</p>
        </div>
        <div className="revenue-card">
          <h3>This Month</h3>
          <p className="revenue-amount">${stats.monthlyRevenue}</p>
        </div>
        <div className="revenue-card">
          <h3>Average Per Member</h3>
          <p className="revenue-amount">${stats.averageRevenue}</p>
        </div>
      </div>

      <div className="payment-history">
        <h3>Payment History</h3>
        <table className="payments-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Member</th>
              <th>Amount</th>
              <th>Type</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((payment: any, index: number) => (
              <tr key={index}>
                <td>
                  {new Date(payment.account.timestamp.toNumber() * 1000).toLocaleDateString()}
                </td>
                <td>
                  {payment.account.member.toString().slice(0, 4)}...
                  {payment.account.member.toString().slice(-4)}
                </td>
                <td>${(payment.account.amount / 1_000_000).toFixed(2)}</td>
                <td>
                  <span className="payment-type">
                    {Object.keys(payment.account.paymentType)[0]}
                  </span>
                </td>
                <td>
                  <span className="status-badge success">Completed</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Content Upload Modal
 */
function ContentUploadModal({ creatorPubkey, onClose, onSuccess }: any) {
  const { program, programId } = useAnchorProgram();
  const { publicKey } = useWallet();

  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState('article');
  const [requiredTier, setRequiredTier] = useState('bronze');
  const [contentUri, setContentUri] = useState('');
  const [uploading, setUploading] = useState(false);

  async function handleUpload() {
    if (!program || !publicKey) return;

    if (!title || !contentUri) {
      toast.error('Please fill in all fields');
      return;
    }

    setUploading(true);

    try {
      const [creatorProfilePda] = PublicKey.findProgramAddressSync(
        [Buffer.from('creator'), creatorPubkey.toBuffer()],
        programId
      );

      // Get next content ID
      const creatorProfile = await program.account.creatorProfile.fetch(creatorProfilePda);
      const contentId = creatorProfile.contentCount;

      const [contentPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('content'),
          creatorPubkey.toBuffer(),
          Buffer.from(new Uint8Array(new BigUint64Array([BigInt(contentId)]).buffer)),
        ],
        programId
      );

      const tierEnum = { [requiredTier]: {} };

      const tx = await program.methods
        .createContent({
          contentId,
          title,
          contentType,
          contentUri,
          requiredTier: tierEnum,
        })
        .accounts({
          creatorProfile: creatorProfilePda,
          content: contentPda,
          creator: publicKey,
          systemProgram: PublicKey.SystemProgram.programId,
        })
        .rpc();

      console.log('Content created:', tx);
      toast.success('Content uploaded successfully!');
      onSuccess();
    } catch (error) {
      console.error('Error uploading content:', error);
      toast.error('Failed to upload content');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>

        <h2>Upload New Content</h2>

        <div className="form-group">
          <label>Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Content title"
          />
        </div>

        <div className="form-group">
          <label>Content Type</label>
          <select value={contentType} onChange={(e) => setContentType(e.target.value)}>
            <option value="article">Article</option>
            <option value="video">Video</option>
            <option value="audio">Audio</option>
            <option value="image">Image</option>
            <option value="file">File</option>
          </select>
        </div>

        <div className="form-group">
          <label>Required Tier</label>
          <select value={requiredTier} onChange={(e) => setRequiredTier(e.target.value)}>
            <option value="bronze">Bronze</option>
            <option value="silver">Silver</option>
            <option value="gold">Gold</option>
          </select>
        </div>

        <div className="form-group">
          <label>Content URI (IPFS/Arweave/URL)</label>
          <input
            type="text"
            value={contentUri}
            onChange={(e) => setContentUri(e.target.value)}
            placeholder="https://..."
          />
        </div>

        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={handleUpload} disabled={uploading}>
            {uploading ? 'Uploading...' : 'Upload Content'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Helper functions
function calculateStats(profile: any, memberships: any[], content: any[], payments: any[]) {
  const totalMembers = memberships.length;
  const totalContent = content.length;

  // Count by tier
  const tierCounts = {
    bronze: memberships.filter((m) => Object.keys(m.account.tier)[0] === 'bronze').length,
    silver: memberships.filter((m) => Object.keys(m.account.tier)[0] === 'silver').length,
    gold: memberships.filter((m) => Object.keys(m.account.tier)[0] === 'gold').length,
  };

  // Calculate percentages
  const tierPercentages = {
    bronze: totalMembers > 0 ? (tierCounts.bronze / totalMembers) * 100 : 0,
    silver: totalMembers > 0 ? (tierCounts.silver / totalMembers) * 100 : 0,
    gold: totalMembers > 0 ? (tierCounts.gold / totalMembers) * 100 : 0,
  };

  // Calculate revenue
  const totalRevenue = payments.reduce(
    (sum, p) => sum + p.account.amount / 1_000_000,
    0
  );

  const revenueByTier = {
    bronze: 0,
    silver: 0,
    gold: 0,
  };

  const averageRevenue = totalMembers > 0 ? totalRevenue / totalMembers : 0;

  // Monthly revenue (last 30 days)
  const thirtyDaysAgo = Date.now() / 1000 - 30 * 24 * 60 * 60;
  const monthlyRevenue = payments
    .filter((p) => p.account.timestamp.toNumber() > thirtyDaysAgo)
    .reduce((sum, p) => sum + p.account.amount / 1_000_000, 0);

  return {
    totalMembers,
    totalContent,
    totalRevenue: totalRevenue.toFixed(2),
    monthlyRevenue: monthlyRevenue.toFixed(2),
    averageRevenue: averageRevenue.toFixed(2),
    tierCounts,
    tierPercentages,
    revenueByTier,
  };
}

function getTierIcon(tier: any): string {
  const tierName = Object.keys(tier)[0];
  const icons = { bronze: '🥉', silver: '🥈', gold: '🥇' };
  return icons[tierName] || '🎫';
}

// Styles would be in global CSS
