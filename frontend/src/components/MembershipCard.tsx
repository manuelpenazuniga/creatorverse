/**
 * Membership Card Component
 *
 * Displays user's NFT membership tier with visual styling.
 * Shows tier benefits, voting power, and expiry date.
 */

import { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { useAnchorProgram } from '../contexts/AnchorProvider';
import { formatDistanceToNow } from 'date-fns';

interface MembershipCardProps {
  creatorPubkey: PublicKey;
  onUpgrade?: () => void;
}

export function MembershipCard({ creatorPubkey, onUpgrade }: MembershipCardProps) {
  const { program } = useAnchorProgram();
  const { publicKey } = useWallet();
  const [membership, setMembership] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!program || !publicKey) return;

    async function loadMembership() {
      try {
        // Derive membership PDA
        const [membershipPda] = PublicKey.findProgramAddressSync(
          [
            Buffer.from('membership'),
            creatorPubkey.toBuffer(),
            publicKey!.toBuffer(),
          ],
          program.programId
        );

        // Fetch membership data
        const membershipData = await program.account.membership.fetch(membershipPda);
        setMembership(membershipData);
      } catch (error) {
        console.log('No membership found');
        setMembership(null);
      } finally {
        setLoading(false);
      }
    }

    loadMembership();
  }, [program, publicKey, creatorPubkey]);

  if (loading) {
    return <div className="membership-card loading">Loading membership...</div>;
  }

  if (!membership) {
    return (
      <div className="membership-card no-membership">
        <h3>No Membership</h3>
        <p>You don't have a membership yet. Purchase one to access exclusive content!</p>
        <button className="btn-primary" onClick={onUpgrade}>
          Get Membership
        </button>
      </div>
    );
  }

  // Calculate tier details
  const tierConfig = getTierConfig(membership.tier);
  const isExpired = Date.now() / 1000 > membership.expiryTime.toNumber();
  const daysRemaining = Math.floor(
    (membership.expiryTime.toNumber() - Date.now() / 1000) / 86400
  );

  return (
    <div className={`membership-card tier-${tierConfig.name.toLowerCase()}`}>
      {/* Tier Badge */}
      <div className="tier-badge">
        <div className="tier-icon">{tierConfig.icon}</div>
        <div className="tier-info">
          <h2>{tierConfig.name} Member</h2>
          <p className="tier-subtitle">{tierConfig.tagline}</p>
        </div>
      </div>

      {/* Membership Details */}
      <div className="membership-details">
        <div className="detail-row">
          <span className="detail-label">Voting Power</span>
          <span className="detail-value">{tierConfig.votingPower}x</span>
        </div>

        <div className="detail-row">
          <span className="detail-label">Content Access</span>
          <span className="detail-value">{tierConfig.access}</span>
        </div>

        <div className="detail-row">
          <span className="detail-label">Renewals</span>
          <span className="detail-value">{membership.renewalCount} times</span>
        </div>

        <div className="detail-row">
          <span className="detail-label">Status</span>
          <span className={`status-badge ${isExpired ? 'expired' : 'active'}`}>
            {isExpired ? 'Expired' : 'Active'}
          </span>
        </div>

        {!isExpired && (
          <div className="detail-row">
            <span className="detail-label">Expires</span>
            <span className="detail-value">
              {formatDistanceToNow(new Date(membership.expiryTime.toNumber() * 1000), {
                addSuffix: true,
              })}
            </span>
          </div>
        )}
      </div>

      {/* Benefits List */}
      <div className="benefits-section">
        <h4>Benefits</h4>
        <ul className="benefits-list">
          {tierConfig.benefits.map((benefit, index) => (
            <li key={index}>
              <span className="benefit-icon">✓</span>
              {benefit}
            </li>
          ))}
        </ul>
      </div>

      {/* Action Buttons */}
      <div className="card-actions">
        {isExpired ? (
          <button className="btn-renew" onClick={onUpgrade}>
            Renew Membership
          </button>
        ) : daysRemaining <= 7 ? (
          <button className="btn-warning" onClick={onUpgrade}>
            Renew Early (Expires in {daysRemaining} days)
          </button>
        ) : (
          tierConfig.name !== 'Gold' && (
            <button className="btn-upgrade" onClick={onUpgrade}>
              Upgrade to {tierConfig.name === 'Bronze' ? 'Silver' : 'Gold'}
            </button>
          )
        )}
      </div>
    </div>
  );
}

// Tier configuration helper
function getTierConfig(tier: any) {
  const tierName = Object.keys(tier)[0];

  const configs = {
    bronze: {
      name: 'Bronze',
      icon: '🥉',
      tagline: 'Essential Access',
      votingPower: 1,
      access: 'Bronze Content',
      benefits: [
        'Access to Bronze tier content',
        '1x voting power in governance',
        'Community Discord access',
        'Monthly newsletter',
      ],
    },
    silver: {
      name: 'Silver',
      icon: '🥈',
      tagline: 'Enhanced Experience',
      votingPower: 3,
      access: 'Bronze + Silver Content',
      benefits: [
        'All Bronze benefits',
        'Access to Silver tier content',
        '3x voting power in governance',
        'Early access to new content',
        'Exclusive AMAs',
      ],
    },
    gold: {
      name: 'Gold',
      icon: '🥇',
      tagline: 'Premium VIP',
      votingPower: 5,
      access: 'All Content',
      benefits: [
        'All Silver benefits',
        'Access to ALL content',
        '5x voting power in governance',
        'Create governance proposals',
        '1-on-1 sessions with creator',
        'Behind-the-scenes access',
      ],
    },
  };

  return configs[tierName.toLowerCase()] || configs.bronze;
}

// Styles
const styles = `
.membership-card {
  border-radius: 20px;
  padding: 2rem;
  background: white;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
  transition: all 0.3s ease;
}

.membership-card.loading,
.membership-card.no-membership {
  text-align: center;
  padding: 3rem;
}

.membership-card.tier-bronze {
  border: 3px solid #cd7f32;
  background: linear-gradient(135deg, #fff8f0 0%, #ffffff 100%);
}

.membership-card.tier-silver {
  border: 3px solid #c0c0c0;
  background: linear-gradient(135deg, #f5f7fa 0%, #ffffff 100%);
}

.membership-card.tier-gold {
  border: 3px solid #ffd700;
  background: linear-gradient(135deg, #fffbea 0%, #ffffff 100%);
}

.tier-badge {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 2rem;
}

.tier-icon {
  font-size: 4rem;
}

.tier-info h2 {
  margin: 0;
  font-size: 2rem;
  font-weight: 700;
}

.tier-subtitle {
  color: #6b7280;
  margin: 0.25rem 0 0;
}

.membership-details {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 2rem;
  padding: 1.5rem;
  background: rgba(255, 255, 255, 0.5);
  border-radius: 12px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.detail-label {
  color: #6b7280;
  font-weight: 500;
}

.detail-value {
  font-weight: 700;
  color: #111827;
}

.status-badge {
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  font-size: 0.875rem;
  font-weight: 600;
}

.status-badge.active {
  background: #d1fae5;
  color: #065f46;
}

.status-badge.expired {
  background: #fee2e2;
  color: #991b1b;
}

.benefits-section {
  margin-bottom: 2rem;
}

.benefits-section h4 {
  margin: 0 0 1rem;
  font-size: 1.125rem;
  font-weight: 600;
}

.benefits-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.benefits-list li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0;
  color: #374151;
}

.benefit-icon {
  color: #10b981;
  font-weight: 700;
}

.card-actions {
  display: flex;
  gap: 1rem;
}

.btn-primary,
.btn-renew,
.btn-upgrade,
.btn-warning {
  flex: 1;
  padding: 1rem;
  border: none;
  border-radius: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.btn-renew {
  background: #10b981;
  color: white;
}

.btn-upgrade {
  background: #fbbf24;
  color: #78350f;
}

.btn-warning {
  background: #f59e0b;
  color: white;
}

.btn-primary:hover,
.btn-renew:hover,
.btn-upgrade:hover,
.btn-warning:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
}
`;
