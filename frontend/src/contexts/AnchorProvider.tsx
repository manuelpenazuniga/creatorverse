/**
 * Anchor Provider Context
 *
 * Provides the Anchor program instance and connection to all components.
 * Handles program initialization and IDL loading.
 */

import { createContext, useContext, useMemo } from 'react';
import { AnchorProvider, Program, Idl } from '@coral-xyz/anchor';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import idl from '../idl/creatorverse.json';

// Program ID from your deployed program
const PROGRAM_ID = new PublicKey('2xNjUmx28dqBf3TawpxJBgaECsEHaDRkyVCgnNaQfdxQ');

interface AnchorContextType {
  program: Program | null;
  programId: PublicKey;
}

const AnchorContext = createContext<AnchorContextType>({
  program: null,
  programId: PROGRAM_ID,
});

export function AnchorProviderWrapper({ children }: { children: React.ReactNode }) {
  const { connection } = useConnection();
  const wallet = useWallet();

  const program = useMemo(() => {
    if (!wallet.publicKey) return null;

    try {
      // Create provider with wallet and connection
      const provider = new AnchorProvider(
        connection,
        wallet as any,
        { commitment: 'confirmed' }
      );

      // Initialize program with IDL
      return new Program(idl as Idl, provider);
    } catch (error) {
      console.error('Error initializing Anchor program:', error);
      return null;
    }
  }, [connection, wallet.publicKey]);

  return (
    <AnchorContext.Provider value={{ program, programId: PROGRAM_ID }}>
      {children}
    </AnchorContext.Provider>
  );
}

// Hook to use Anchor program in components
export function useAnchorProgram() {
  const context = useContext(AnchorContext);
  if (!context) {
    throw new Error('useAnchorProgram must be used within AnchorProviderWrapper');
  }
  return context;
}
