/**
 * Purchase Membership Modal Component
 *
 * Handles the complete membership purchase flow:
 * 1. Select tier (Bronze/Silver/Gold)
 * 2. Choose payment method (One-time or Subscription)
 * 3. Process USDC payment
 * 4. Mint membership NFT
 */

import { useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY } from '@solana/web3.js';
import { getAssociatedTokenAddress, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { BN } from '@coral-xyz/anchor';
import { useAnchorProgram } from '../contexts/AnchorProvider';
import toast from 'react-hot-toast';

interface PurchaseMembershipModalProps {
  creatorPubkey: PublicKey;
  onClose: () => void;
  onSuccess: () => void;
}

export function PurchaseMembershipModal({
  creatorPubkey,
  onClose,
  onSuccess,
}: PurchaseMembershipModalProps) {
  const { program, programId } = useAnchorProgram();
  const { publicKey, signTransaction } = useWallet();

  const [step, setStep] = useState<'select' | 'payment' | 'processing'>('select');
  const [selectedTier, setSelectedTier] = useState<'bronze' | 'silver' | 'gold'>('bronze');
  const [paymentType, setPaymentType] = useState<'onetime' | 'subscription'>('onetime');
  const [loading, setLoading] = useState(false);

  // Tier pricing (in USDC, 6 decimals)
  const tierPricing = {
    bronze: { price: 10_000_000, duration: 30 * 24 * 60 * 60 }, // 10 USDC, 30 days
    silver: { price: 25_000_000, duration: 30 * 24 * 60 * 60 }, // 25 USDC
    gold: { price: 50_000_000, duration: 30 * 24 * 60 * 60 },   // 50 USDC
  };

  /**
   * Step 1: Mint Membership NFT
   * Creates the membership PDA and mints NFT to user
   */
  async function mintMembership() {
    if (!program || !publicKey) return null;

    try {
      // Derive PDAs
      const [platformPda] = PublicKey.findProgramAddressSync(
        [Buffer.from('platform')],
        programId
      );

      const [creatorProfilePda] = PublicKey.findProgramAddressSync(
        [Buffer.from('creator'), creatorPubkey.toBuffer()],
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

      // Create mint keypair for NFT
      const mintKeypair = web3.Keypair.generate();

      // Get associated token account for member
      const memberTokenAccount = await getAssociatedTokenAddress(
        mintKeypair.publicKey,
        publicKey
      );

      // Mint membership NFT
      const tx = await program.methods
        .mintMembership({
          tier: { [selectedTier]: {} },
          metadataUri: `https://creatorverse.io/metadata/${selectedTier}`,
        })
        .accounts({
          platform: platformPda,
          creatorProfile: creatorProfilePda,
          creator: creatorPubkey,
          membership: membershipPda,
          mint: mintKeypair.publicKey,
          memberTokenAccount: memberTokenAccount,
          member: publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
          rent: SYSVAR_RENT_PUBKEY,
        })
        .signers([mintKeypair])
        .rpc();

      console.log('Membership minted:', tx);
      return { membershipPda, tx };
    } catch (error) {
      console.error('Error minting membership:', error);
      throw error;
    }
  }

  /**
   * Step 2: Process USDC Payment
   * Handles fee splitting between creator and platform
   */
  async function processPayment(membershipPda: PublicKey) {
    if (!program || !publicKey) return;

    try {
      // USDC mint address (Devnet)
      const usdcMint = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');

      // Derive PDAs
      const [platformPda] = PublicKey.findProgramAddressSync(
        [Buffer.from('platform')],
        programId
      );

      const [creatorProfilePda] = PublicKey.findProgramAddressSync(
        [Buffer.from('creator'), creatorPubkey.toBuffer()],
        programId
      );

      // Fetch platform and creator data
      const platform = await program.account.platform.fetch(platformPda);
      const creatorProfile = await program.account.creatorProfile.fetch(creatorProfilePda);

      // Get token accounts
      const memberUsdcAccount = await getAssociatedTokenAddress(usdcMint, publicKey);
      const creatorUsdcAccount = await getAssociatedTokenAddress(
        usdcMint,
        creatorProfile.treasury
      );
      const platformUsdcAccount = await getAssociatedTokenAddress(
        usdcMint,
        platform.treasury
      );

      // Generate payment ID
      const paymentId = new BN(Date.now());

      const [paymentRecordPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('payment'),
          membershipPda.toBuffer(),
          paymentId.toArrayLike(Buffer, 'le', 8),
        ],
        programId
      );

      // Process payment
      const tx = await program.methods
        .processPayment({
          paymentId: paymentId,
          paymentType: { initial: {} },
          expectedAmount: new BN(tierPricing[selectedTier].price),
        })
        .accounts({
          platform: platformPda,
          creatorProfile: creatorProfilePda,
          creator: creatorPubkey,
          membership: membershipPda,
          paymentRecord: paymentRecordPda,
          memberUsdcAccount: memberUsdcAccount,
          creatorUsdcAccount: creatorUsdcAccount,
          platformUsdcAccount: platformUsdcAccount,
          usdcMint: usdcMint,
          member: publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      console.log('Payment processed:', tx);
      return tx;
    } catch (error) {
      console.error('Error processing payment:', error);
      throw error;
    }
  }

  /**
   * Step 3: Setup Subscription (if selected)
   * Creates escrow for recurring payments
   */
  async function setupSubscription(membershipPda: PublicKey) {
    if (!program || !publicKey || paymentType !== 'subscription') return;

    try {
      const usdcMint = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');

      const [creatorProfilePda] = PublicKey.findProgramAddressSync(
        [Buffer.from('creator'), creatorPubkey.toBuffer()],
        programId
      );

      const [escrowPda] = PublicKey.findProgramAddressSync(
        [Buffer.from('escrow'), membershipPda.toBuffer()],
        programId
      );

      const escrowUsdcAccount = await getAssociatedTokenAddress(
        usdcMint,
        escrowPda,
        true
      );

      const memberUsdcAccount = await getAssociatedTokenAddress(usdcMint, publicKey);

      // Deposit 6 months worth (could be configurable)
      const depositAmount = new BN(tierPricing[selectedTier].price * 6);
      const paymentInterval = new BN(tierPricing[selectedTier].duration);

      const tx = await program.methods
        .setupEscrow({
          depositAmount: depositAmount,
          paymentInterval: paymentInterval,
        })
        .accounts({
          creatorProfile: creatorProfilePda,
          creator: creatorPubkey,
          membership: membershipPda,
          paymentEscrow: escrowPda,
          escrowUsdcAccount: escrowUsdcAccount,
          memberUsdcAccount: memberUsdcAccount,
          usdcMint: usdcMint,
          member: publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
          rent: SYSVAR_RENT_PUBKEY,
        })
        .rpc();

      console.log('Subscription setup:', tx);
      return tx;
    } catch (error) {
      console.error('Error setting up subscription:', error);
      throw error;
    }
  }

  /**
   * Complete purchase flow
   */
  async function handlePurchase() {
    if (!program || !publicKey) {
      toast.error('Please connect your wallet');
      return;
    }

    setLoading(true);
    setStep('processing');

    try {
      // Step 1: Mint NFT
      toast.loading('Minting membership NFT...');
      const mintResult = await mintMembership();
      if (!mintResult) throw new Error('Failed to mint membership');

      // Step 2: Process payment
      toast.loading('Processing USDC payment...');
      await processPayment(mintResult.membershipPda);

      // Step 3: Setup subscription (if selected)
      if (paymentType === 'subscription') {
        toast.loading('Setting up auto-renewal...');
        await setupSubscription(mintResult.membershipPda);
      }

      toast.success('Membership purchased successfully!');
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('Purchase error:', error);
      toast.error(error.message || 'Failed to purchase membership');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>

        <h2>Purchase Membership</h2>

        {/* Step 1: Select Tier */}
        {step === 'select' && (
          <div className="tier-selection">
            <h3>Choose Your Tier</h3>

            <div className="tier-options">
              {(['bronze', 'silver', 'gold'] as const).map((tier) => (
                <div
                  key={tier}
                  className={`tier-option ${selectedTier === tier ? 'selected' : ''}`}
                  onClick={() => setSelectedTier(tier)}
                >
                  <div className="tier-header">
                    <span className="tier-icon">{getTierIcon(tier)}</span>
                    <h4>{tier.charAt(0).toUpperCase() + tier.slice(1)}</h4>
                  </div>
                  <div className="tier-price">
                    {tierPricing[tier].price / 1_000_000} USDC/month
                  </div>
                  <div className="tier-power">
                    {getTierVotingPower(tier)}x voting power
                  </div>
                </div>
              ))}
            </div>

            <button className="btn-primary btn-large" onClick={() => setStep('payment')}>
              Continue
            </button>
          </div>
        )}

        {/* Step 2: Payment Method */}
        {step === 'payment' && (
          <div className="payment-selection">
            <h3>Payment Method</h3>

            <div className="payment-options">
              <div
                className={`payment-option ${paymentType === 'onetime' ? 'selected' : ''}`}
                onClick={() => setPaymentType('onetime')}
              >
                <h4>One-Time Payment</h4>
                <p>Pay {tierPricing[selectedTier].price / 1_000_000} USDC now</p>
                <p className="payment-note">Manual renewal required each month</p>
              </div>

              <div
                className={`payment-option ${paymentType === 'subscription' ? 'selected' : ''}`}
                onClick={() => setPaymentType('subscription')}
              >
                <h4>Auto-Renewal Subscription</h4>
                <p>
                  Deposit {(tierPricing[selectedTier].price * 6) / 1_000_000} USDC (6 months)
                </p>
                <p className="payment-note">
                  ✨ Automatic monthly renewal, never miss access!
                </p>
              </div>
            </div>

            <div className="payment-summary">
              <h4>Payment Summary</h4>
              <div className="summary-row">
                <span>Tier:</span>
                <span>{selectedTier.toUpperCase()}</span>
              </div>
              <div className="summary-row">
                <span>Amount:</span>
                <span>
                  {paymentType === 'subscription'
                    ? (tierPricing[selectedTier].price * 6) / 1_000_000
                    : tierPricing[selectedTier].price / 1_000_000}{' '}
                  USDC
                </span>
              </div>
              <div className="summary-row">
                <span>Duration:</span>
                <span>
                  {paymentType === 'subscription' ? '6 months (auto-renewing)' : '30 days'}
                </span>
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setStep('select')}>
                Back
              </button>
              <button
                className="btn-primary btn-large"
                onClick={handlePurchase}
                disabled={loading}
              >
                {loading ? 'Processing...' : 'Purchase Now'}
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Processing */}
        {step === 'processing' && (
          <div className="processing-state">
            <div className="spinner"></div>
            <h3>Processing Your Purchase...</h3>
            <p>Please confirm the transactions in your wallet</p>
            <div className="processing-steps">
              <div className="step">✓ Minting NFT</div>
              <div className="step">✓ Processing Payment</div>
              {paymentType === 'subscription' && <div className="step">✓ Setting up Auto-Renewal</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Helper functions
function getTierIcon(tier: string) {
  const icons = { bronze: '🥉', silver: '🥈', gold: '🥇' };
  return icons[tier] || '🎫';
}

function getTierVotingPower(tier: string) {
  const power = { bronze: 1, silver: 3, gold: 5 };
  return power[tier] || 1;
}

// Styles would be in global CSS file
