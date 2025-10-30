/**
 * PDA (Program Derived Address) Utilities
 *
 * Helper functions for deriving PDAs consistently across the frontend
 */

import { PublicKey } from '@solana/web3.js';
import { BN } from '@coral-xyz/anchor';

/**
 * Derive Platform PDA
 */
export function derivePlatformPda(programId: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('platform')],
    programId
  );
}

/**
 * Derive Creator Profile PDA
 */
export function deriveCreatorProfilePda(
  creatorPubkey: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('creator'), creatorPubkey.toBuffer()],
    programId
  );
}

/**
 * Derive Membership PDA
 */
export function deriveMembershipPda(
  creatorPubkey: PublicKey,
  memberPubkey: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('membership'),
      creatorPubkey.toBuffer(),
      memberPubkey.toBuffer(),
    ],
    programId
  );
}

/**
 * Derive Content PDA
 */
export function deriveContentPda(
  creatorPubkey: PublicKey,
  contentId: number | BN,
  programId: PublicKey
): [PublicKey, number] {
  const contentIdBN = typeof contentId === 'number' ? new BN(contentId) : contentId;
  const contentIdBytes = contentIdBN.toArrayLike(Buffer, 'le', 8);

  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('content'),
      creatorPubkey.toBuffer(),
      contentIdBytes,
    ],
    programId
  );
}

/**
 * Derive Payment Record PDA
 */
export function derivePaymentRecordPda(
  membershipPubkey: PublicKey,
  paymentId: number | BN,
  programId: PublicKey
): [PublicKey, number] {
  const paymentIdBN = typeof paymentId === 'number' ? new BN(paymentId) : paymentId;
  const paymentIdBytes = paymentIdBN.toArrayLike(Buffer, 'le', 8);

  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('payment'),
      membershipPubkey.toBuffer(),
      paymentIdBytes,
    ],
    programId
  );
}

/**
 * Derive Payment Escrow PDA
 */
export function derivePaymentEscrowPda(
  membershipPubkey: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('escrow'), membershipPubkey.toBuffer()],
    programId
  );
}

/**
 * Derive Governance Config PDA
 */
export function deriveGovernanceConfigPda(
  creatorPubkey: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('governance'), creatorPubkey.toBuffer()],
    programId
  );
}

/**
 * Derive Proposal PDA
 */
export function deriveProposalPda(
  creatorPubkey: PublicKey,
  proposalId: number | BN,
  programId: PublicKey
): [PublicKey, number] {
  const proposalIdBN = typeof proposalId === 'number' ? new BN(proposalId) : proposalId;
  const proposalIdBytes = proposalIdBN.toArrayLike(Buffer, 'le', 8);

  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('proposal'),
      creatorPubkey.toBuffer(),
      proposalIdBytes,
    ],
    programId
  );
}

/**
 * Derive Vote PDA
 */
export function deriveVotePda(
  proposalPubkey: PublicKey,
  voterPubkey: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('vote'),
      proposalPubkey.toBuffer(),
      voterPubkey.toBuffer(),
    ],
    programId
  );
}

/**
 * Convert number to u64 byte array (little-endian)
 */
export function numberToU64Bytes(num: number): Buffer {
  return Buffer.from(new Uint8Array(new BigUint64Array([BigInt(num)]).buffer));
}

/**
 * Batch derive multiple PDAs
 */
export function deriveAllPdasForMember(
  creatorPubkey: PublicKey,
  memberPubkey: PublicKey,
  programId: PublicKey
) {
  const [membershipPda, membershipBump] = deriveMembershipPda(
    creatorPubkey,
    memberPubkey,
    programId
  );

  const [escrowPda, escrowBump] = derivePaymentEscrowPda(
    membershipPda,
    programId
  );

  const [creatorProfilePda, creatorBump] = deriveCreatorProfilePda(
    creatorPubkey,
    programId
  );

  const [governanceConfigPda, governanceBump] = deriveGovernanceConfigPda(
    creatorPubkey,
    programId
  );

  return {
    membership: { pda: membershipPda, bump: membershipBump },
    escrow: { pda: escrowPda, bump: escrowBump },
    creatorProfile: { pda: creatorProfilePda, bump: creatorBump },
    governanceConfig: { pda: governanceConfigPda, bump: governanceBump },
  };
}

/**
 * Derive all PDAs for a creator
 */
export function deriveAllPdasForCreator(
  creatorPubkey: PublicKey,
  programId: PublicKey
) {
  const [creatorProfilePda, creatorBump] = deriveCreatorProfilePda(
    creatorPubkey,
    programId
  );

  const [governanceConfigPda, governanceBump] = deriveGovernanceConfigPda(
    creatorPubkey,
    programId
  );

  return {
    creatorProfile: { pda: creatorProfilePda, bump: creatorBump },
    governanceConfig: { pda: governanceConfigPda, bump: governanceBump },
  };
}
