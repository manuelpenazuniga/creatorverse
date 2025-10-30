/**
 * Constants
 *
 * Application-wide constants for configuration
 */

import { PublicKey } from '@solana/web3.js';

/**
 * Network Configuration
 */
export const NETWORK = process.env.NEXT_PUBLIC_NETWORK || 'devnet';

export const RPC_ENDPOINTS = {
  mainnet: process.env.NEXT_PUBLIC_RPC_MAINNET || 'https://api.mainnet-beta.solana.com',
  devnet: process.env.NEXT_PUBLIC_RPC_DEVNET || 'https://api.devnet.solana.com',
  testnet: 'https://api.testnet.solana.com',
  localhost: 'http://localhost:8899',
};

export const RPC_ENDPOINT = RPC_ENDPOINTS[NETWORK] || RPC_ENDPOINTS.devnet;

/**
 * Program IDs
 */
export const PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID || '11111111111111111111111111111111'
);

/**
 * Token Addresses
 */
// USDC on Devnet
export const USDC_MINT_DEVNET = new PublicKey(
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
);

// USDC on Mainnet
export const USDC_MINT_MAINNET = new PublicKey(
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
);

export const USDC_MINT = NETWORK === 'mainnet' ? USDC_MINT_MAINNET : USDC_MINT_DEVNET;

/**
 * Tier Configuration
 */
export const TIER_CONFIG = {
  bronze: {
    name: 'Bronze',
    icon: '🥉',
    color: '#cd7f32',
    votingPower: 1,
    price: 10_000_000, // 10 USDC (6 decimals)
    duration: 30 * 24 * 60 * 60, // 30 days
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
    color: '#c0c0c0',
    votingPower: 3,
    price: 25_000_000, // 25 USDC
    duration: 30 * 24 * 60 * 60,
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
    color: '#ffd700',
    votingPower: 5,
    price: 50_000_000, // 50 USDC
    duration: 30 * 24 * 60 * 60,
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

/**
 * Payment Types
 */
export const PAYMENT_TYPES = {
  initial: 'Initial Purchase',
  renewal: 'Renewal',
  upgrade: 'Tier Upgrade',
  escrow: 'Escrow Deposit',
};

/**
 * Proposal Categories
 */
export const PROPOSAL_CATEGORIES = [
  'content',
  'treasury',
  'governance',
  'membership',
  'platform',
  'other',
];

/**
 * Proposal Status
 */
export const PROPOSAL_STATUS = {
  pending: 'Pending',
  active: 'Active',
  passed: 'Passed',
  rejected: 'Rejected',
  executed: 'Executed',
  cancelled: 'Cancelled',
};

/**
 * Content Types
 */
export const CONTENT_TYPES = [
  { value: 'video', label: 'Video', icon: '🎥' },
  { value: 'article', label: 'Article', icon: '📄' },
  { value: 'audio', label: 'Audio', icon: '🎵' },
  { value: 'image', label: 'Image', icon: '🖼️' },
  { value: 'file', label: 'File', icon: '📁' },
];

/**
 * Fee Configuration
 */
export const FEE_CONFIG = {
  platformFeeBps: 500, // 5% (500 basis points)
  bpsDenominator: 10000,
};

/**
 * Time Constants
 */
export const TIME = {
  minute: 60,
  hour: 60 * 60,
  day: 24 * 60 * 60,
  week: 7 * 24 * 60 * 60,
  month: 30 * 24 * 60 * 60,
};

/**
 * Subscription Configuration
 */
export const SUBSCRIPTION_CONFIG = {
  defaultMonths: 6,
  minMonths: 1,
  maxMonths: 12,
};

/**
 * Governance Configuration
 */
export const GOVERNANCE_CONFIG = {
  defaultVotingDuration: 7 * TIME.day, // 7 days
  minVotingDuration: 1 * TIME.day,
  maxVotingDuration: 30 * TIME.day,
  defaultQuorumPercentage: 20,
  minQuorumPercentage: 1,
  maxQuorumPercentage: 100,
};

/**
 * UI Configuration
 */
export const UI_CONFIG = {
  maxTitleLength: 100,
  maxDescriptionLength: 1000,
  maxBioLength: 500,
  addressDisplayChars: 4,
  toastDuration: 3000,
};

/**
 * Explorer URLs
 */
export const EXPLORER_URLS = {
  mainnet: 'https://explorer.solana.com',
  devnet: 'https://explorer.solana.com',
  testnet: 'https://explorer.solana.com',
  localhost: 'https://explorer.solana.com',
};

export function getExplorerUrl(address: string, type: 'address' | 'tx' = 'address'): string {
  const baseUrl = EXPLORER_URLS[NETWORK] || EXPLORER_URLS.devnet;
  const cluster = NETWORK === 'mainnet' ? '' : `?cluster=${NETWORK}`;
  return `${baseUrl}/${type}/${address}${cluster}`;
}

/**
 * Local Storage Keys
 */
export const STORAGE_KEYS = {
  walletName: 'creatorverse_wallet',
  theme: 'creatorverse_theme',
  recentCreators: 'creatorverse_recent_creators',
};

/**
 * API Configuration
 */
export const API_CONFIG = {
  ipfsGateway: 'https://gateway.pinata.cloud/ipfs/',
  arweaveGateway: 'https://arweave.net/',
};

/**
 * Error Messages
 */
export const ERROR_MESSAGES = {
  walletNotConnected: 'Please connect your wallet',
  insufficientFunds: 'Insufficient funds',
  transactionFailed: 'Transaction failed',
  membershipExpired: 'Your membership has expired',
  insufficientTier: 'Your tier is too low for this content',
  alreadyVoted: 'You have already voted on this proposal',
  proposalNotActive: 'This proposal is no longer active',
  notAuthorized: 'You are not authorized to perform this action',
};

/**
 * Success Messages
 */
export const SUCCESS_MESSAGES = {
  membershipPurchased: 'Membership purchased successfully!',
  membershipRenewed: 'Membership renewed successfully!',
  contentUploaded: 'Content uploaded successfully!',
  voteCast: 'Vote cast successfully!',
  proposalCreated: 'Proposal created successfully!',
  proposalFinalized: 'Proposal finalized!',
};

/**
 * Decimal Precision
 */
export const DECIMALS = {
  usdc: 6,
  sol: 9,
  nft: 0,
};
