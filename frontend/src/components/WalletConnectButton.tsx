/**
 * Wallet Connect Button Component
 *
 * Provides a button to connect/disconnect Solana wallets (Phantom, Solflare, etc.)
 * Displays wallet address when connected.
 */

import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { useState, useEffect } from 'react';

export function WalletConnectButton() {
  const { publicKey, connected } = useWallet();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Prevent hydration mismatch
  if (!mounted) return null;

  return (
    <div className="wallet-connect">
      <WalletMultiButton className="wallet-button" />

      {connected && publicKey && (
        <div className="wallet-info">
          <span className="wallet-label">Connected:</span>
          <span className="wallet-address">
            {publicKey.toBase58().slice(0, 4)}...{publicKey.toBase58().slice(-4)}
          </span>
        </div>
      )}
    </div>
  );
}

// Styles (add to your global CSS or styled-components)
const styles = `
.wallet-connect {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.wallet-button {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border: none;
  border-radius: 12px;
  padding: 12px 24px;
  color: white;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
}

.wallet-button:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(102, 126, 234, 0.4);
}

.wallet-info {
  display: flex;
  flex-direction: column;
  font-size: 14px;
}

.wallet-label {
  color: #6b7280;
  font-size: 12px;
}

.wallet-address {
  color: #111827;
  font-weight: 600;
  font-family: monospace;
}
`;
