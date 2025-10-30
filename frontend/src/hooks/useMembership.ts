/**
 * useMembership Hook
 *
 * Custom hook for fetching and managing membership data
 */

import { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { useAnchorProgram } from '../contexts/AnchorProvider';

export function useMembership(creatorPubkey: PublicKey | null) {
  const { program, programId } = useAnchorProgram();
  const { publicKey } = useWallet();

  const [membership, setMembership] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!program || !publicKey || !creatorPubkey) {
      setMembership(null);
      setLoading(false);
      return;
    }

    async function fetchMembership() {
      try {
        setLoading(true);
        setError(null);

        const [membershipPda] = PublicKey.findProgramAddressSync(
          [
            Buffer.from('membership'),
            creatorPubkey!.toBuffer(),
            publicKey!.toBuffer(),
          ],
          programId
        );

        const membershipData = await program!.account.membership.fetch(membershipPda);
        setMembership({
          ...membershipData,
          publicKey: membershipPda,
        });
      } catch (err) {
        console.log('No membership found');
        setMembership(null);
        setError('No membership found');
      } finally {
        setLoading(false);
      }
    }

    fetchMembership();
  }, [program, publicKey, creatorPubkey, programId]);

  // Helper functions
  const isActive = membership
    ? Date.now() / 1000 < membership.expiryTime.toNumber()
    : false;

  const tierName = membership
    ? Object.keys(membership.tier)[0]
    : null;

  const votingPower = membership
    ? getTierVotingPower(membership.tier)
    : 0;

  const daysRemaining = membership
    ? Math.floor((membership.expiryTime.toNumber() - Date.now() / 1000) / 86400)
    : 0;

  return {
    membership,
    loading,
    error,
    isActive,
    tierName,
    votingPower,
    daysRemaining,
    refetch: () => {
      if (program && publicKey && creatorPubkey) {
        setLoading(true);
        // Trigger re-fetch by updating a dependency
      }
    },
  };
}

function getTierVotingPower(tier: any): number {
  const tierName = Object.keys(tier)[0];
  const power = { bronze: 1, silver: 3, gold: 5 };
  return power[tierName] || 1;
}
