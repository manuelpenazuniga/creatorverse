/**
 * Mint Membership NFT Script
 *
 * Mints a test membership NFT for a given tier (Bronze/Silver/Gold).
 * Creates the membership PDA and mints an SPL token NFT to the member.
 *
 * Usage:
 *   ts-node scripts/mint-membership.ts --network devnet --creator <CREATOR_PUBKEY> --tier bronze
 *   ts-node scripts/mint-membership.ts --network devnet --creator <CREATOR_PUBKEY> --tier silver --member <MEMBER_KEYPAIR>
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet } from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
} from "@solana/spl-token";
import fs from "fs";
import path from "path";

const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localhost: "http://localhost:8899",
};

const TIERS = ["bronze", "silver", "gold"] as const;
type Tier = (typeof TIERS)[number];

async function main() {
  // Parse arguments
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const creatorArg = args.find((arg) => arg.startsWith("--creator="));
  const tierArg = args.find((arg) => arg.startsWith("--tier="));
  const memberArg = args.find((arg) => arg.startsWith("--member="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const creatorPubkeyStr = creatorArg?.split("=")[1];
  const tier = (tierArg?.split("=")[1] || "bronze") as Tier;
  const memberKeypairPath =
    memberArg?.split("=")[1] || path.join(process.env.HOME!, ".config/solana/id.json");

  if (!creatorPubkeyStr) {
    console.error("❌ Missing --creator argument");
    console.log("Usage: ts-node scripts/mint-membership.ts --creator <PUBKEY> --tier <TIER>");
    process.exit(1);
  }

  if (!TIERS.includes(tier)) {
    console.error(`❌ Invalid tier. Must be: ${TIERS.join(", ")}`);
    process.exit(1);
  }

  console.log("\n🎫 Mint Membership NFT");
  console.log("======================");
  console.log(`Network: ${network}`);
  console.log(`Tier: ${tier.toUpperCase()}\n`);

  // Load config
  const configPath = path.join(__dirname, `../config/deployment-${network}.json`);
  if (!fs.existsSync(configPath)) {
    console.error("❌ Deployment config not found. Run deploy.ts first.");
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  const programId = new PublicKey(config.programId);
  const platformPda = new PublicKey(config.platformPda);
  const creatorPubkey = new PublicKey(creatorPubkeyStr);

  // Setup connection
  const connection = new Connection(NETWORKS[network], "confirmed");
  const memberKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(memberKeypairPath, "utf-8")))
  );
  const wallet = new Wallet(memberKeypair);

  console.log(`Creator: ${creatorPubkey.toString()}`);
  console.log(`Member: ${wallet.publicKey.toString()}`);

  const balance = await connection.getBalance(wallet.publicKey);
  console.log(`Member Balance: ${balance / 1e9} SOL\n`);

  if (balance < 0.1 * 1e9) {
    console.error("❌ Insufficient balance. Need at least 0.1 SOL for rent and fees.");
    process.exit(1);
  }

  // Setup Anchor
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  const idl = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../target/idl/creatorverse.json"), "utf-8")
  );
  const program = new Program(idl, provider);

  // Derive PDAs
  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
    programId
  );

  const [membershipPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("membership"), creatorPubkey.toBuffer(), wallet.publicKey.toBuffer()],
    programId
  );

  console.log(`Creator Profile PDA: ${creatorProfilePda.toString()}`);
  console.log(`Membership PDA: ${membershipPda.toString()}\n`);

  // Check if membership already exists
  try {
    const existingMembership = await program.account.membership.fetch(membershipPda);
    console.log("⚠️  Membership already exists!");
    console.log(`   Tier: ${Object.keys(existingMembership.tier)[0].toUpperCase()}`);
    console.log(`   Joined: ${new Date(existingMembership.joinedAt.toNumber() * 1000)}`);
    console.log(
      `   Expires: ${new Date(existingMembership.expiryTime.toNumber() * 1000)}\n`
    );
    process.exit(0);
  } catch (error) {
    // Membership doesn't exist, continue
  }

  // Verify creator profile exists
  try {
    const creatorProfile = await program.account.creatorProfile.fetch(creatorProfilePda);
    console.log(`✅ Creator Profile found: ${creatorProfile.name}\n`);
  } catch (error) {
    console.error("❌ Creator profile not found. Run create-creator.ts first.");
    process.exit(1);
  }

  // Generate mint keypair for the NFT
  const mintKeypair = Keypair.generate();
  console.log(`Mint (NFT): ${mintKeypair.publicKey.toString()}`);

  // Get associated token account for member
  const memberTokenAccount = await getAssociatedTokenAddress(
    mintKeypair.publicKey,
    wallet.publicKey
  );
  console.log(`Member Token Account: ${memberTokenAccount.toString()}\n`);

  // Metadata URI (could be IPFS/Arweave in production)
  const metadataUri = `https://creatorverse.io/metadata/${tier}`;

  console.log("🔨 Minting membership NFT...");

  try {
    const tierEnum = { [tier]: {} };

    const tx = await program.methods
      .mintMembership({
        tier: tierEnum,
        metadataUri,
      })
      .accounts({
        platform: platformPda,
        creatorProfile: creatorProfilePda,
        creator: creatorPubkey,
        membership: membershipPda,
        mint: mintKeypair.publicKey,
        memberTokenAccount: memberTokenAccount,
        member: wallet.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .signers([mintKeypair])
      .rpc();

    console.log("✅ Membership NFT minted!");
    console.log(`   Transaction: ${tx}\n`);

    // Fetch and display membership details
    const membership = await program.account.membership.fetch(membershipPda);

    console.log("📋 Membership Details:");
    console.log(`   Tier: ${Object.keys(membership.tier)[0].toUpperCase()}`);
    console.log(`   NFT Mint: ${membership.nftMint.toString()}`);
    console.log(`   Joined: ${new Date(membership.joinedAt.toNumber() * 1000)}`);
    console.log(`   Expires: ${new Date(membership.expiryTime.toNumber() * 1000)}`);
    console.log(`   Voting Power: ${getVotingPower(tier)}x`);
    console.log(`   Renewal Count: ${membership.renewalCount}\n`);

    // Fetch updated creator stats
    const updatedProfile = await program.account.creatorProfile.fetch(creatorProfilePda);
    console.log("📊 Updated Creator Stats:");
    console.log(`   Total Members: ${updatedProfile.totalMembers.toString()}`);
    console.log(`   Bronze: ${updatedProfile.bronzeCount.toString()}`);
    console.log(`   Silver: ${updatedProfile.silverCount.toString()}`);
    console.log(`   Gold: ${updatedProfile.goldCount.toString()}\n`);

    // Save membership info
    const membershipInfo = {
      network,
      creator: creatorPubkey.toString(),
      member: wallet.publicKey.toString(),
      membershipPda: membershipPda.toString(),
      nftMint: mintKeypair.publicKey.toString(),
      tier,
      votingPower: getVotingPower(tier),
      mintedAt: new Date().toISOString(),
      expiresAt: new Date(membership.expiryTime.toNumber() * 1000).toISOString(),
      transaction: tx,
    };

    const infoPath = path.join(
      __dirname,
      `../config/membership-${wallet.publicKey.toString().slice(0, 8)}.json`
    );
    fs.writeFileSync(infoPath, JSON.stringify(membershipInfo, null, 2));
    console.log("📄 Membership info saved to:", infoPath);

    // Display explorer link
    const explorerUrl = getExplorerUrl(tx, "tx", network);
    console.log("🔗 Explorer:", explorerUrl, "\n");

    console.log("✅ Minting complete!");
    console.log("\nNext steps:");
    console.log("1. Run scripts/process-payment.ts to simulate payment");
    console.log("2. Run scripts/access-content.ts to test gated content");
    console.log("3. Run scripts/cast-vote.ts to participate in governance\n");
  } catch (error) {
    console.error("❌ Error minting membership:", error);
    process.exit(1);
  }
}

function getVotingPower(tier: Tier): number {
  const power = { bronze: 1, silver: 3, gold: 5 };
  return power[tier];
}

function getExplorerUrl(signature: string, type: "tx" | "address", network: string): string {
  const cluster = network === "mainnet" ? "" : `?cluster=${network}`;
  return `https://explorer.solana.com/${type}/${signature}${cluster}`;
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
