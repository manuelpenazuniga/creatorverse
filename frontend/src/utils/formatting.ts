/**
 * Formatting Utilities
 *
 * Helper functions for formatting addresses, dates, amounts, etc.
 */

import { PublicKey } from '@solana/web3.js';

/**
 * Truncate a Solana address to show first and last 4 characters
 */
export function truncateAddress(address: PublicKey | string, chars = 4): string {
  const addressStr = typeof address === 'string' ? address : address.toBase58();
  return `${addressStr.slice(0, chars)}...${addressStr.slice(-chars)}`;
}

/**
 * Format USDC amount from lamports (6 decimals) to dollars
 */
export function formatUSDC(lamports: number | bigint): string {
  const amount = Number(lamports) / 1_000_000;
  return amount.toFixed(2);
}

/**
 * Format USDC with currency symbol
 */
export function formatUSDCWithSymbol(lamports: number | bigint): string {
  return `$${formatUSDC(lamports)}`;
}

/**
 * Format SOL amount from lamports to SOL
 */
export function formatSOL(lamports: number | bigint): string {
  const amount = Number(lamports) / 1_000_000_000;
  return amount.toFixed(4);
}

/**
 * Format date to readable string
 */
export function formatDate(timestamp: number | Date): string {
  const date = typeof timestamp === 'number' ? new Date(timestamp * 1000) : timestamp;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format date with time
 */
export function formatDateTime(timestamp: number | Date): string {
  const date = typeof timestamp === 'number' ? new Date(timestamp * 1000) : timestamp;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Format relative time (e.g., "2 days ago")
 */
export function formatRelativeTime(timestamp: number): string {
  const seconds = Math.floor(Date.now() / 1000 - timestamp);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  if (seconds < 2592000) return `${Math.floor(seconds / 86400)} days ago`;
  if (seconds < 31536000) return `${Math.floor(seconds / 2592000)} months ago`;
  return `${Math.floor(seconds / 31536000)} years ago`;
}

/**
 * Format tier name from enum
 */
export function formatTierName(tier: any): string {
  const tierName = Object.keys(tier)[0];
  return tierName.charAt(0).toUpperCase() + tierName.slice(1);
}

/**
 * Get tier icon emoji
 */
export function getTierIcon(tier: any): string {
  const tierName = Object.keys(tier)[0].toLowerCase();
  const icons: Record<string, string> = {
    bronze: '🥉',
    silver: '🥈',
    gold: '🥇',
  };
  return icons[tierName] || '🎫';
}

/**
 * Get tier color for styling
 */
export function getTierColor(tier: any): string {
  const tierName = Object.keys(tier)[0].toLowerCase();
  const colors: Record<string, string> = {
    bronze: '#cd7f32',
    silver: '#c0c0c0',
    gold: '#ffd700',
  };
  return colors[tierName] || '#gray';
}

/**
 * Get voting power for tier
 */
export function getTierVotingPower(tier: any): number {
  const tierName = Object.keys(tier)[0].toLowerCase();
  const power: Record<string, number> = {
    bronze: 1,
    silver: 3,
    gold: 5,
  };
  return power[tierName] || 1;
}

/**
 * Format large numbers with commas
 */
export function formatNumber(num: number): string {
  return num.toLocaleString('en-US');
}

/**
 * Format percentage
 */
export function formatPercentage(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

/**
 * Validate Solana address
 */
export function isValidAddress(address: string): boolean {
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
}

/**
 * Copy text to clipboard
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Format proposal status
 */
export function formatProposalStatus(status: any): string {
  const statusName = Object.keys(status)[0];
  return statusName.charAt(0).toUpperCase() + statusName.slice(1);
}

/**
 * Format proposal category
 */
export function formatProposalCategory(category: any): string {
  const categoryName = Object.keys(category)[0];
  return categoryName.charAt(0).toUpperCase() + categoryName.slice(1);
}

/**
 * Get content type icon
 */
export function getContentTypeIcon(contentType: string): string {
  const icons: Record<string, string> = {
    video: '🎥',
    article: '📄',
    audio: '🎵',
    image: '🖼️',
    file: '📁',
  };
  return icons[contentType] || '📄';
}

/**
 * Format duration in seconds to readable string
 */
export function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (days > 0) return `${days} day${days > 1 ? 's' : ''}`;
  if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''}`;
  return `${minutes} minute${minutes > 1 ? 's' : ''}`;
}

/**
 * Calculate days remaining until expiry
 */
export function getDaysRemaining(expiryTimestamp: number): number {
  const now = Date.now() / 1000;
  const secondsRemaining = expiryTimestamp - now;
  return Math.floor(secondsRemaining / 86400);
}

/**
 * Check if membership is expired
 */
export function isMembershipExpired(expiryTimestamp: number): boolean {
  return Date.now() / 1000 >= expiryTimestamp;
}

/**
 * Check if membership is expiring soon (within 7 days)
 */
export function isMembershipExpiringSoon(expiryTimestamp: number): boolean {
  const daysRemaining = getDaysRemaining(expiryTimestamp);
  return daysRemaining > 0 && daysRemaining <= 7;
}
