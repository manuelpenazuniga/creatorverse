/**
 * Check Accounts Script
 *
 * Helper utility to check the state of all program accounts for debugging.
 * Displays platform, creator profiles, memberships, proposals, etc.
 *
 * Usage:
 *   ts-node scripts/helpers/check-accounts.ts --network devnet
 *   ts-node scripts/helpers/check-accounts.ts --network devnet --creator <PUBKEY>
 */

import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";
import fs from "fs";
import path from "path";

const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localhost: "http://localhost:8899",
};

async function main() {
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const creatorArg = args.find((arg) => arg.startsWith("--creator="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const creatorPubkeyStr = creatorArg?.split("=")[1];

  console.log("\n🔍 Check Program Accounts");
  console.log("=========================");
  console.log(`Network: ${network}\n`);

  // Load config
  const configPath = path.join(__dirname, `../../config/deployment-${network}.json`);
  if (!fs.existsSync(configPath)) {
    console.error("❌ Deployment config not found.");
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  const programId = new PublicKey(config.programId);
  const platformPda = new PublicKey(config.platformPda);

  console.log(`Program ID: ${programId.toString()}`);
  console.log(`Platform PDA: ${platformPda.toString()}\n`);

  // Setup connection
  const connection = new Connection(NETWORKS[network], "confirmed");

  // Setup Anchor (without wallet for read-only)
  const provider = new anchor.AnchorProvider(
    connection,
    {} as any,
    { commitment: "confirmed" }
  );
  const idl = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../../target/idl/creatorverse.json"), "utf-8")
  );
  const program = new Program(idl, provider);

  // Check platform
  console.log("🏛️  Platform Account");
  console.log("-------------------");
  try {
    const platform = await program.account.platform.fetch(platformPda);
    console.log(`✅ Platform initialized`);
    console.log(`   Authority: ${platform.authority.toString()}`);
    console.log(`   Treasury: ${platform.treasury.toString()}`);
    console.log(`   Platform Fee: ${platform.platformFeeBps / 100}%`);
    console.log(`   Total Creators: ${platform.totalCreators.toString()}`);
    console.log(`   Total Memberships: ${platform.totalMemberships.toString()}\n`);
  } catch (error) {
    console.log("❌ Platform not initialized\n");
  }

  // If creator specified, check their accounts
  if (creatorPubkeyStr) {
    const creatorPubkey = new PublicKey(creatorPubkeyStr);
    await checkCreatorAccounts(program, programId, creatorPubkey);
  } else {
    // List all creators
    console.log("👥 All Creator Profiles");
    console.log("-----------------------");
    try {
      const creatorProfiles = await program.account.creatorProfile.all();
      if (creatorProfiles.length === 0) {
        console.log("No creator profiles found\n");
      } else {
        creatorProfiles.forEach((profile, index) => {
          console.log(`${index + 1}. ${profile.account.name}`);
          console.log(`   Creator: ${profile.account.creator.toString()}`);
          console.log(`   Members: ${profile.account.totalMembers.toString()}`);
          console.log(`   Content: ${profile.account.contentCount.toString()}`);
          console.log(
            `   Revenue: ${profile.account.totalRevenue.toNumber() / 1_000_000} USDC\n`
          );
        });
      }
    } catch (error) {
      console.log("Error fetching creator profiles\n");
    }
  }

  console.log("✅ Account check complete!\n");
}

async function checkCreatorAccounts(
  program: Program,
  programId: PublicKey,
  creatorPubkey: PublicKey
) {
  console.log(`📊 Creator: ${creatorPubkey.toString()}`);
  console.log("=====================================\n");

  // Creator Profile
  console.log("👤 Creator Profile");
  console.log("------------------");
  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
    programId
  );

  try {
    const profile = await program.account.creatorProfile.fetch(creatorProfilePda);
    console.log(`✅ Profile exists`);
    console.log(`   PDA: ${creatorProfilePda.toString()}`);
    console.log(`   Name: ${profile.name}`);
    console.log(`   Bio: ${profile.bio}`);
    console.log(`   Treasury: ${profile.treasury.toString()}`);
    console.log(`   Total Members: ${profile.totalMembers.toString()}`);
    console.log(`   - Bronze: ${profile.bronzeCount.toString()}`);
    console.log(`   - Silver: ${profile.silverCount.toString()}`);
    console.log(`   - Gold: ${profile.goldCount.toString()}`);
    console.log(`   Content Count: ${profile.contentCount.toString()}`);
    console.log(`   Total Revenue: ${profile.totalRevenue.toNumber() / 1_000_000} USDC\n`);
  } catch (error) {
    console.log("❌ Profile not found\n");
    return;
  }

  // Governance Config
  console.log("🗳️  Governance Config");
  console.log("---------------------");
  const [governanceConfigPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("governance"), creatorPubkey.toBuffer()],
    programId
  );

  try {
    const governance = await program.account.governanceConfig.fetch(governanceConfigPda);
    console.log(`✅ Governance initialized`);
    console.log(`   PDA: ${governanceConfigPda.toString()}`);
    console.log(`   Proposal Count: ${governance.proposalCount.toString()}`);
    console.log(`   Total Votes Cast: ${governance.totalVotesCast.toString()}`);
    console.log(`   Min Quorum: ${governance.minQuorumPercentage}%\n`);
  } catch (error) {
    console.log("❌ Governance not initialized\n");
  }

  // Memberships
  console.log("🎫 Memberships");
  console.log("--------------");
  try {
    const memberships = await program.account.membership.all([
      {
        memcmp: {
          offset: 8,
          bytes: creatorPubkey.toBase58(),
        },
      },
    ]);

    if (memberships.length === 0) {
      console.log("No memberships found\n");
    } else {
      memberships.forEach((membership, index) => {
        const tier = Object.keys(membership.account.tier)[0];
        const isExpired = Date.now() / 1000 > membership.account.expiryTime.toNumber();

        console.log(`${index + 1}. ${tier.toUpperCase()} - ${isExpired ? "EXPIRED" : "ACTIVE"}`);
        console.log(`   Member: ${membership.account.member.toString()}`);
        console.log(`   NFT Mint: ${membership.account.nftMint.toString()}`);
        console.log(`   Joined: ${new Date(membership.account.joinedAt.toNumber() * 1000)}`);
        console.log(`   Expires: ${new Date(membership.account.expiryTime.toNumber() * 1000)}`);
        console.log(`   Renewals: ${membership.account.renewalCount}\n`);
      });
    }
  } catch (error) {
    console.log("Error fetching memberships\n");
  }

  // Content
  console.log("📄 Content");
  console.log("----------");
  try {
    const content = await program.account.content.all([
      {
        memcmp: {
          offset: 8,
          bytes: creatorPubkey.toBase58(),
        },
      },
    ]);

    if (content.length === 0) {
      console.log("No content found\n");
    } else {
      content.forEach((item, index) => {
        const tier = Object.keys(item.account.requiredTier)[0];
        console.log(`${index + 1}. ${item.account.title}`);
        console.log(`   Type: ${item.account.contentType}`);
        console.log(`   Required Tier: ${tier.toUpperCase()}`);
        console.log(`   Published: ${item.account.isPublished ? "Yes" : "No"}`);
        console.log(`   Views: ${item.account.viewCount.toString()}\n`);
      });
    }
  } catch (error) {
    console.log("Error fetching content\n");
  }

  // Proposals
  console.log("📜 Proposals");
  console.log("------------");
  try {
    const proposals = await program.account.proposal.all([
      {
        memcmp: {
          offset: 8,
          bytes: creatorPubkey.toBase58(),
        },
      },
    ]);

    if (proposals.length === 0) {
      console.log("No proposals found\n");
    } else {
      proposals.forEach((proposal, index) => {
        const status = Object.keys(proposal.account.status)[0];
        const category = Object.keys(proposal.account.category)[0];

        console.log(`${index + 1}. ${proposal.account.title}`);
        console.log(`   ID: ${proposal.account.proposalId.toString()}`);
        console.log(`   Category: ${category}`);
        console.log(`   Status: ${status.toUpperCase()}`);
        console.log(`   For: ${proposal.account.votesFor.toString()}`);
        console.log(`   Against: ${proposal.account.votesAgainst.toString()}`);
        console.log(`   Abstain: ${proposal.account.votesAbstain.toString()}`);
        console.log(
          `   Ends: ${new Date(proposal.account.votingEndTime.toNumber() * 1000)}\n`
        );
      });
    }
  } catch (error) {
    console.log("Error fetching proposals\n");
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
