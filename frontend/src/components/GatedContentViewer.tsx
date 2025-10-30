/**
 * Gated Content Viewer Component
 *
 * Displays content with tier-based access control.
 * Checks user's membership before showing content.
 * Shows upgrade prompt if tier is insufficient.
 */

import { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { useAnchorProgram } from '../contexts/AnchorProvider';
import toast from 'react-hot-toast';

interface GatedContentViewerProps {
  creatorPubkey: PublicKey;
  contentId: number;
}

export function GatedContentViewer({ creatorPubkey, contentId }: GatedContentViewerProps) {
  const { program, programId } = useAnchorProgram();
  const { publicKey } = useWallet();

  const [content, setContent] = useState<any>(null);
  const [membership, setMembership] = useState<any>(null);
  const [hasAccess, setHasAccess] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accessing, setAccessing] = useState(false);

  useEffect(() => {
    loadContentAndCheckAccess();
  }, [program, publicKey, creatorPubkey, contentId]);

  /**
   * Load content metadata and check if user has access
   */
  async function loadContentAndCheckAccess() {
    if (!program) return;

    try {
      // Derive content PDA
      const [contentPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('content'),
          creatorPubkey.toBuffer(),
          Buffer.from(new Uint8Array(new BigUint64Array([BigInt(contentId)]).buffer)),
        ],
        programId
      );

      // Fetch content data
      const contentData = await program.account.content.fetch(contentPda);
      setContent(contentData);

      // Check membership if user is connected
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

          // Check if member's tier can access this content
          const currentTime = Math.floor(Date.now() / 1000);
          const canAccess = checkTierAccess(
            membershipData.tier,
            contentData.requiredTier,
            membershipData.expiryTime.toNumber(),
            currentTime
          );

          setHasAccess(canAccess);
        } catch (error) {
          // No membership found
          setMembership(null);
          setHasAccess(false);
        }
      }
    } catch (error) {
      console.error('Error loading content:', error);
      toast.error('Failed to load content');
    } finally {
      setLoading(false);
    }
  }

  /**
   * Access content (on-chain verification)
   * Records view count on blockchain
   */
  async function accessContent() {
    if (!program || !publicKey || !membership) return;

    setAccessing(true);

    try {
      const [contentPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('content'),
          creatorPubkey.toBuffer(),
          Buffer.from(new Uint8Array(new BigUint64Array([BigInt(contentId)]).buffer)),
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

      // Call access_content instruction (increments view count)
      const tx = await program.methods
        .accessContent(contentId)
        .accounts({
          content: contentPda,
          membership: membershipPda,
          member: publicKey,
        })
        .rpc();

      console.log('Content accessed:', tx);

      // Reload content to get updated view count
      const updatedContent = await program.account.content.fetch(contentPda);
      setContent(updatedContent);

      toast.success('Content access verified!');
    } catch (error: any) {
      console.error('Error accessing content:', error);

      if (error.message.includes('MembershipExpired')) {
        toast.error('Your membership has expired. Please renew!');
      } else if (error.message.includes('InsufficientTierLevel')) {
        toast.error('Your tier is too low for this content. Please upgrade!');
      } else {
        toast.error('Failed to access content');
      }
    } finally {
      setAccessing(false);
    }
  }

  if (loading) {
    return (
      <div className="content-viewer loading">
        <div className="spinner"></div>
        <p>Loading content...</p>
      </div>
    );
  }

  if (!content) {
    return (
      <div className="content-viewer error">
        <p>Content not found</p>
      </div>
    );
  }

  const requiredTierName = getTierName(content.requiredTier);
  const userTierName = membership ? getTierName(membership.tier) : null;

  return (
    <div className="content-viewer">
      {/* Content Header */}
      <div className="content-header">
        <div className="content-meta">
          <h1>{content.title}</h1>
          <div className="content-info">
            <span className="content-type">{content.contentType}</span>
            <span className="content-tier">
              {getTierIcon(content.requiredTier)} {requiredTierName} Required
            </span>
            <span className="content-views">👁 {content.viewCount.toString()} views</span>
          </div>
        </div>

        {content.isPublished ? (
          <span className="status-badge published">Published</span>
        ) : (
          <span className="status-badge draft">Draft</span>
        )}
      </div>

      {/* Access Control */}
      {!publicKey ? (
        // Not connected
        <div className="access-gate">
          <div className="gate-icon">🔒</div>
          <h3>Connect Wallet to View</h3>
          <p>Please connect your Solana wallet to access this content.</p>
        </div>
      ) : !membership ? (
        // No membership
        <div className="access-gate">
          <div className="gate-icon">🎫</div>
          <h3>Membership Required</h3>
          <p>
            You need a {requiredTierName} membership or higher to access this content.
          </p>
          <button className="btn-primary">Purchase Membership</button>
        </div>
      ) : !hasAccess ? (
        // Insufficient tier or expired
        <div className="access-gate">
          <div className="gate-icon">⬆️</div>
          <h3>Upgrade Required</h3>
          <p>
            Your {userTierName} membership doesn't have access to this content.
            {requiredTierName} or higher required.
          </p>
          <button className="btn-upgrade">Upgrade to {requiredTierName}</button>
        </div>
      ) : (
        // Has access
        <div className="content-body">
          <div className="content-actions">
            <button
              className="btn-access"
              onClick={accessContent}
              disabled={accessing}
            >
              {accessing ? 'Verifying Access...' : 'Access Content'}
            </button>
          </div>

          {/* Content Display */}
          <div className="content-display">
            {renderContent(content)}
          </div>

          {/* Additional Info */}
          <div className="content-footer">
            <p className="access-note">
              ✅ Your {userTierName} membership grants you access to this content
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Helper: Check if user's tier can access required tier
 */
function checkTierAccess(
  userTier: any,
  requiredTier: any,
  expiryTime: number,
  currentTime: number
): boolean {
  // Check if membership is expired
  if (currentTime >= expiryTime) {
    return false;
  }

  const userTierName = Object.keys(userTier)[0];
  const requiredTierName = Object.keys(requiredTier)[0];

  const tierHierarchy = { bronze: 1, silver: 2, gold: 3 };

  return tierHierarchy[userTierName] >= tierHierarchy[requiredTierName];
}

/**
 * Helper: Get tier name from enum
 */
function getTierName(tier: any): string {
  return Object.keys(tier)[0].charAt(0).toUpperCase() + Object.keys(tier)[0].slice(1);
}

/**
 * Helper: Get tier icon
 */
function getTierIcon(tier: any): string {
  const tierName = Object.keys(tier)[0];
  const icons = { bronze: '🥉', silver: '🥈', gold: '🥇' };
  return icons[tierName] || '🎫';
}

/**
 * Render content based on type
 */
function renderContent(content: any) {
  const contentType = content.contentType;

  switch (contentType) {
    case 'video':
      return (
        <div className="video-player">
          <video controls src={content.contentUri} />
        </div>
      );

    case 'article':
      return (
        <div className="article-content">
          <iframe
            src={content.contentUri}
            title={content.title}
            className="article-iframe"
          />
        </div>
      );

    case 'image':
      return (
        <div className="image-gallery">
          <img src={content.contentUri} alt={content.title} />
        </div>
      );

    case 'audio':
      return (
        <div className="audio-player">
          <audio controls src={content.contentUri} />
        </div>
      );

    case 'file':
      return (
        <div className="file-download">
          <a href={content.contentUri} download className="btn-download">
            Download File
          </a>
        </div>
      );

    default:
      return (
        <div className="generic-content">
          <a href={content.contentUri} target="_blank" rel="noopener noreferrer">
            View Content
          </a>
        </div>
      );
  }
}

// Styles
const styles = `
.content-viewer {
  max-width: 900px;
  margin: 0 auto;
  padding: 2rem;
}

.content-viewer.loading,
.content-viewer.error {
  text-align: center;
  padding: 4rem;
}

.content-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 2rem;
  padding-bottom: 2rem;
  border-bottom: 2px solid #e5e7eb;
}

.content-meta h1 {
  margin: 0 0 1rem;
  font-size: 2.5rem;
  font-weight: 700;
}

.content-info {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.content-type,
.content-tier,
.content-views {
  padding: 0.5rem 1rem;
  background: #f3f4f6;
  border-radius: 9999px;
  font-size: 0.875rem;
  font-weight: 500;
}

.status-badge {
  padding: 0.5rem 1rem;
  border-radius: 9999px;
  font-size: 0.875rem;
  font-weight: 600;
}

.status-badge.published {
  background: #d1fae5;
  color: #065f46;
}

.status-badge.draft {
  background: #fef3c7;
  color: #92400e;
}

.access-gate {
  text-align: center;
  padding: 4rem 2rem;
  background: #f9fafb;
  border-radius: 16px;
  border: 2px dashed #d1d5db;
}

.gate-icon {
  font-size: 4rem;
  margin-bottom: 1rem;
}

.access-gate h3 {
  margin: 1rem 0;
  font-size: 1.75rem;
  font-weight: 700;
}

.access-gate p {
  margin: 1rem 0 2rem;
  color: #6b7280;
  font-size: 1.125rem;
}

.content-body {
  margin-top: 2rem;
}

.content-actions {
  margin-bottom: 2rem;
}

.btn-access {
  width: 100%;
  padding: 1.25rem;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 12px;
  font-size: 1.125rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
}

.btn-access:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(102, 126, 234, 0.4);
}

.btn-access:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

.content-display {
  background: white;
  border-radius: 16px;
  padding: 2rem;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
}

.video-player video,
.article-iframe,
.image-gallery img {
  width: 100%;
  border-radius: 8px;
}

.audio-player audio {
  width: 100%;
}

.file-download {
  text-align: center;
  padding: 2rem;
}

.btn-download {
  display: inline-block;
  padding: 1rem 2rem;
  background: #10b981;
  color: white;
  text-decoration: none;
  border-radius: 8px;
  font-weight: 600;
  transition: all 0.3s ease;
}

.btn-download:hover {
  background: #059669;
  transform: translateY(-2px);
}

.content-footer {
  margin-top: 2rem;
  padding: 1.5rem;
  background: #f0fdf4;
  border-radius: 12px;
  border-left: 4px solid #10b981;
}

.access-note {
  margin: 0;
  color: #065f46;
  font-weight: 500;
}
`;
