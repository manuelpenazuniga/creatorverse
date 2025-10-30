/**
 * Create Proposal Script
 *
 * Creates a test governance proposal. Only Gold tier members can create proposals.
 * Tests the governance system with different proposal categories.
 *
 * Usage:
 *   ts-node scripts/create-proposal.ts --network devnet --creator <CREATOR_PUBKEY>
 *   ts-node scripts/create-proposal.ts --network devnet --creator <CREATOR_PUBKEY> --category treasury
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet, BN } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import fs from "fs";
import path from "path";
import readline from "readline";

const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localhost: "http://localhost:8899",
};

const CATEGORIES = ["content", "treasury", "governance", "membership", "platform", "other"];

async function main() {
  // Parse arguments
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const creatorArg = args.find((arg) => arg.startsWith("--creator="));
  const categoryArg = args.find((arg) => arg.startsWith("--category="));
  const memberArg = args.find((arg) => arg.startsWith("--member="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const creatorPubkeyStr = creatorArg?.split("=")[1];
  const category = categoryArg?.split("=")[1] || "content";
  const memberKeypairPath =
    memberArg?.split("=")[1] || path.join(process.env.HOME!, ".config/solana/id.json");

  if (!creatorPubkeyStr) {
    console.error("❌ Missing --creator argument");
    process.exit(1);
  }

  if (!CATEGORIES.includes(category)) {
    console.error(`❌ Invalid category. Must be: ${CATEGORIES.join(", ")}`);
    process.exit(1);
  }

  console.log("\n🗳️  Create Governance Proposal");
  console.log("==============================");
  console.log(`Network: ${network}`);
  console.log(`Category: ${category}\n`);

  // Load config
  const configPath = path.join(__dirname, `../config/deployment-${network}.json`);
  if (!fs.existsSync(configPath)) {
    console.error("❌ Deployment config not found.");
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  const programId = new PublicKey(config.programId);
  const creatorPubkey = new PublicKey(creatorPubkeyStr);

  // Setup connection
  const connection = new Connection(NETWORKS[network], "confirmed");
  const memberKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(memberKeypairPath, "utf-8")))
  );
  const wallet = new Wallet(memberKeypair);

  console.log(`Creator: ${creatorPubkey.toString()}`);
  console.log(`Proposer: ${wallet.publicKey.toString()}\n`);

  // Setup Anchor
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  const idl = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../target/idl/creatorverse.json"), "utf-8")
  );
  const program = new Program(idl, provider);

  // Derive PDAs
  const [governanceConfigPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("governance"), creatorPubkey.toBuffer()],
    programId
  );

  const [membershipPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("membership"), creatorPubkey.toBuffer(), wallet.publicKey.toBuffer()],
    programId
  );

  console.log(`Governance Config PDA: ${governanceConfigPda.toString()}`);
  console.log(`Membership PDA: ${membershipPda.toString()}\n`);

  // Verify membership exists and is Gold tier
  try {
    const membership = await program.account.membership.fetch(membershipPda);
    const tier = Object.keys(membership.tier)[0];

    console.log(`✅ Membership found: ${tier.toUpperCase()}`);

    if (tier !== "gold") {
      console.error("\n❌ Only Gold tier members can create proposals!");
      console.error("   Run mint-membership.ts with --tier gold\n");
      process.exit(1);
    }

    console.log("✅ Gold tier verified\n");
  } catch (error) {
    console.error("❌ Membership not found. Run mint-membership.ts first.");
    process.exit(1);
  }

  // Get governance config
  const governanceConfig = await program.account.governanceConfig.fetch(governanceConfigPda);
  const nextProposalId = governanceConfig.proposalCount;

  console.log(`📊 Governance Stats:`);
  console.log(`   Total Proposals: ${governanceConfig.proposalCount.toString()}`);
  console.log(`   Total Votes Cast: ${governanceConfig.totalVotesCast.toString()}`);
  console.log(`   Next Proposal ID: ${nextProposalId.toString()}\n`);

  // Get proposal details from user
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (query: string): Promise<string> => {
    return new Promise((resolve) => rl.question(query, resolve));
  };

  console.log("Enter proposal details:\n");

  const title = await question("Title (max 100 chars): ");
  const description = await question("Description (max 500 chars): ");
  const durationDays = parseInt(await question("Voting duration (days, default 7): ") || "7");
  const quorumPercentage = parseInt(
    await question("Quorum percentage (default 20): ") || "20"
  );

  rl.close();

  if (!title || !description) {
    console.error("\n❌ Title and description are required");
    process.exit(1);
  }

  // Derive proposal PDA
  const [proposalPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("proposal"),
      creatorPubkey.toBuffer(),
      Buffer.from(new Uint8Array(new BigUint64Array([BigInt(nextProposalId.toString())]).buffer)),
    ],
    programId
  );

  console.log(`\nProposal PDA: ${proposalPda.toString()}`);

  const categoryEnum = { [category]: {} };
  const votingDuration = new BN(durationDays * 24 * 60 * 60);

  console.log("\n📝 Creating proposal...");

  try {
    const tx = await program.methods
      .createProposal({
        title: title.slice(0, 100),
        description: description.slice(0, 500),
        category: categoryEnum,
        votingDuration,
        quorumPercentage,
      })
      .accounts({
        governanceConfig: governanceConfigPda,
        proposal: proposalPda,
        membership: membershipPda,
        proposer: wallet.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("✅ Proposal created!");
    console.log(`   Transaction: ${tx}\n`);

    // Fetch proposal details
    const proposal = await program.account.proposal.fetch(proposalPda);

    console.log("📋 Proposal Details:");
    console.log(`   ID: ${proposal.proposalId.toString()}`);
    console.log(`   Title: ${proposal.title}`);
    console.log(`   Category: ${Object.keys(proposal.category)[0]}`);
    console.log(`   Status: ${Object.keys(proposal.status)[0]}`);
    console.log(`   Quorum: ${proposal.quorumPercentage}%`);
    console.log(`   Created: ${new Date(proposal.createdAt.toNumber() * 1000)}`);
    console.log(`   Voting Ends: ${new Date(proposal.votingEndTime.toNumber() * 1000)}\n`);

    console.log("📊 Vote Tallies:");
    console.log(`   For: ${proposal.votesFor.toString()}`);
    console.log(`   Against: ${proposal.votesAgainst.toString()}`);
    console.log(`   Abstain: ${proposal.votesAbstain.toString()}\n`);

    // Save proposal info
    const proposalInfo = {
      network,
      creator: creatorPubkey.toString(),
      proposer: wallet.publicKey.toString(),
      proposalPda: proposalPda.toString(),
      proposalId: nextProposalId.toString(),
      title,
      description,
      category,
      votingDuration: `${durationDays} days`,
      quorumPercentage: `${quorumPercentage}%`,
      votingEndTime: new Date(proposal.votingEndTime.toNumber() * 1000).toISOString(),
      createdAt: new Date().toISOString(),
      transaction: tx,
    };

    const infoPath = path.join(
      __dirname,
      `../config/proposal-${nextProposalId.toString()}.json`
    );
    fs.writeFileSync(infoPath, JSON.stringify(proposalInfo, null, 2));
    console.log("📄 Proposal info saved to:", infoPath);

    // Display explorer link
    const explorerUrl = getExplorerUrl(tx, "tx", network);
    console.log("🔗 Explorer:", explorerUrl, "\n");

    console.log("✅ Proposal creation complete!");
    console.log("\nNext steps:");
    console.log(`1. Run scripts/cast-vote.ts --proposal ${nextProposalId.toString()} to vote`);
    console.log("2. Wait for voting period to end");
    console.log(`3. Run scripts/finalize-proposal.ts --proposal ${nextProposalId.toString()}\n`);
  } catch (error: any) {
    console.error("❌ Error creating proposal:", error);

    if (error.message?.includes("InsufficientTierLevel")) {
      console.log("\n💡 Tip: Only Gold tier members can create proposals");
    }

    process.exit(1);
  }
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
