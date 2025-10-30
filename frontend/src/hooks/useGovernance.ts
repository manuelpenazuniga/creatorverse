/**
 * useGovernance Hook
 *
 * Custom hook for fetching and managing governance proposals
 */

import { useState, useEffect } from 'react';
import { PublicKey } from '@solana/web3.js';
import { useAnchorProgram } from '../contexts/AnchorProvider';

export function useGovernance(creatorPubkey: PublicKey | null) {
  const { program } = useAnchorProgram();

  const [proposals, setProposals] = useState<any[]>([]);
  const [governanceConfig, setGovernanceConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!program || !creatorPubkey) {
      setProposals([]);
      setGovernanceConfig(null);
      setLoading(false);
      return;
    }

    async function fetchGovernance() {
      try {
        setLoading(true);
        setError(null);

        // Fetch governance config
        const [governanceConfigPda] = PublicKey.findProgramAddressSync(
          [Buffer.from('governance'), creatorPubkey!.toBuffer()],
          program!.programId
        );

        const config = await program!.account.governanceConfig.fetch(governanceConfigPda);
        setGovernanceConfig({
          ...config,
          publicKey: governanceConfigPda,
        });

        // Fetch all proposals for this creator
        const proposalAccounts = await program!.account.proposal.all([
          {
            memcmp: {
              offset: 8, // After discriminator
              bytes: creatorPubkey!.toBase58(),
            },
          },
        ]);

        setProposals(
          proposalAccounts.map((p) => ({
            ...p.account,
            publicKey: p.publicKey,
          }))
        );
      } catch (err: any) {
        console.error('Error fetching governance:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchGovernance();
  }, [program, creatorPubkey]);

  // Filter helpers
  const activeProposals = proposals.filter(
    (p) => Object.keys(p.status)[0] === 'active'
  );

  const passedProposals = proposals.filter(
    (p) => Object.keys(p.status)[0] === 'passed'
  );

  const rejectedProposals = proposals.filter(
    (p) => Object.keys(p.status)[0] === 'rejected'
  );

  return {
    proposals,
    governanceConfig,
    loading,
    error,
    activeProposals,
    passedProposals,
    rejectedProposals,
    refetch: () => {
      if (program && creatorPubkey) {
        setLoading(true);
        // Trigger re-fetch
      }
    },
  };
}
