/**
 * Cast Vote Script
 *
 * Casts a weighted vote on a governance proposal.
 * Voting power is determined by membership tier (Bronze: 1x, Silver: 3x, Gold: 5x).
 *
 * Usage:
 *   ts-node scripts/cast-vote.ts --network devnet --creator <CREATOR_PUBKEY> --proposal 0 --choice for
 *   ts-node scripts/cast-vote.ts --network devnet --creator <CREATOR_PUBKEY> --proposal 0 --choice against
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import fs from "fs";
import path from "path";

const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localhost: "http://localhost:8899",
};

const VOTE_CHOICES = ["for", "against", "abstain"] as const;
type VoteChoice = (typeof VOTE_CHOICES)[number];

async function main() {
  // Parse arguments
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const creatorArg = args.find((arg) => arg.startsWith("--creator="));
  const proposalArg = args.find((arg) => arg.startsWith("--proposal="));
  const choiceArg = args.find((arg) => arg.startsWith("--choice="));
  const memberArg = args.find((arg) => arg.startsWith("--member="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const creatorPubkeyStr = creatorArg?.split("=")[1];
  const proposalId = proposalArg ? parseInt(proposalArg.split("=")[1]) : undefined;
  const choice = (choiceArg?.split("=")[1] || "for") as VoteChoice;
  const memberKeypairPath =
    memberArg?.split("=")[1] || path.join(process.env.HOME!, ".config/solana/id.json");

  if (!creatorPubkeyStr) {
    console.error("❌ Missing --creator argument");
    process.exit(1);
  }

  if (proposalId === undefined) {
    console.error("❌ Missing --proposal argument");
    console.log("Usage: ts-node scripts/cast-vote.ts --creator <PUBKEY> --proposal <ID> --choice <CHOICE>");
    process.exit(1);
  }

  if (!VOTE_CHOICES.includes(choice)) {
    console.error(`❌ Invalid choice. Must be: ${VOTE_CHOICES.join(", ")}`);
    process.exit(1);
  }

  console.log("\n🗳️  Cast Vote");
  console.log("=============");
  console.log(`Network: ${network}`);
  console.log(`Proposal ID: ${proposalId}`);
  console.log(`Vote: ${choice.toUpperCase()}\n`);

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
  console.log(`Voter: ${wallet.publicKey.toString()}\n`);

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

  const [proposalPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("proposal"),
      creatorPubkey.toBuffer(),
      Buffer.from(new Uint8Array(new BigUint64Array([BigInt(proposalId)]).buffer)),
    ],
    programId
  );

  const [membershipPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("membership"), creatorPubkey.toBuffer(), wallet.publicKey.toBuffer()],
    programId
  );

  const [votePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("vote"), proposalPda.toBuffer(), wallet.publicKey.toBuffer()],
    programId
  );

  console.log(`Proposal PDA: ${proposalPda.toString()}`);
  console.log(`Membership PDA: ${membershipPda.toString()}`);
  console.log(`Vote PDA: ${votePda.toString()}\n`);

  // Verify membership exists
  let membership;
  try {
    membership = await program.account.membership.fetch(membershipPda);
    const tier = Object.keys(membership.tier)[0];
    const votingPower = getVotingPower(tier);

    console.log(`✅ Membership found: ${tier.toUpperCase()}`);
    console.log(`   Voting Power: ${votingPower}x\n`);

    // Check if expired
    const currentTime = Date.now() / 1000;
    if (currentTime >= membership.expiryTime.toNumber()) {
      console.error("❌ Membership has expired!");
      console.error(`   Expired: ${new Date(membership.expiryTime.toNumber() * 1000)}\n`);
      process.exit(1);
    }
  } catch (error) {
    console.error("❌ Membership not found. Run mint-membership.ts first.");
    process.exit(1);
  }

  // Fetch proposal
  let proposal;
  try {
    proposal = await program.account.proposal.fetch(proposalPda);
    console.log(`📋 Proposal: "${proposal.title}"`);
    console.log(`   Status: ${Object.keys(proposal.status)[0]}`);
    console.log(`   Category: ${Object.keys(proposal.category)[0]}`);
    console.log(`   Voting Ends: ${new Date(proposal.votingEndTime.toNumber() * 1000)}\n`);

    // Check if voting is still active
    const status = Object.keys(proposal.status)[0];
    if (status !== "active") {
      console.error(`❌ Proposal is not active. Status: ${status}`);
      process.exit(1);
    }

    // Check if voting period has ended
    const currentTime = Date.now() / 1000;
    if (currentTime >= proposal.votingEndTime.toNumber()) {
      console.error("❌ Voting period has ended!");
      console.error(`   Ended: ${new Date(proposal.votingEndTime.toNumber() * 1000)}\n`);
      process.exit(1);
    }
  } catch (error) {
    console.error("❌ Proposal not found.");
    process.exit(1);
  }

  // Check if already voted
  try {
    const existingVote = await program.account.vote.fetch(votePda);
    console.log("⚠️  You have already voted on this proposal!");
    console.log(`   Previous vote: ${Object.keys(existingVote.voteChoice)[0].toUpperCase()}`);
    console.log(`   Voting power used: ${existingVote.votingPower.toString()}x\n`);
    process.exit(0);
  } catch (error) {
    // Haven't voted yet, continue
  }

  console.log("📊 Current Vote Tallies:");
  console.log(`   For: ${proposal.votesFor.toString()}`);
  console.log(`   Against: ${proposal.votesAgainst.toString()}`);
  console.log(`   Abstain: ${proposal.votesAbstain.toString()}\n`);

  console.log(`🗳️  Casting vote: ${choice.toUpperCase()}...`);

  try {
    const voteChoiceEnum = { [choice]: {} };

    const tx = await program.methods
      .castVote({
        voteChoice: voteChoiceEnum,
      })
      .accounts({
        governanceConfig: governanceConfigPda,
        proposal: proposalPda,
        vote: votePda,
        membership: membershipPda,
        voter: wallet.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("✅ Vote cast successfully!");
    console.log(`   Transaction: ${tx}\n`);

    // Fetch updated proposal
    const updatedProposal = await program.account.proposal.fetch(proposalPda);

    console.log("📊 Updated Vote Tallies:");
    console.log(`   For: ${updatedProposal.votesFor.toString()}`);
    console.log(`   Against: ${updatedProposal.votesAgainst.toString()}`);
    console.log(`   Abstain: ${updatedProposal.votesAbstain.toString()}\n`);

    // Fetch vote record
    const voteRecord = await program.account.vote.fetch(votePda);

    console.log("📋 Vote Record:");
    console.log(`   Choice: ${Object.keys(voteRecord.voteChoice)[0].toUpperCase()}`);
    console.log(`   Voting Power: ${voteRecord.votingPower.toString()}x`);
    console.log(`   Timestamp: ${new Date(voteRecord.timestamp.toNumber() * 1000)}\n`);

    // Calculate current results
    const totalVotes =
      updatedProposal.votesFor +
      updatedProposal.votesAgainst +
      updatedProposal.votesAbstain;

    if (totalVotes > 0) {
      const forPercentage = (updatedProposal.votesFor / totalVotes) * 100;
      const againstPercentage = (updatedProposal.votesAgainst / totalVotes) * 100;
      const abstainPercentage = (updatedProposal.votesAbstain / totalVotes) * 100;

      console.log("📈 Current Results:");
      console.log(`   For: ${forPercentage.toFixed(1)}%`);
      console.log(`   Against: ${againstPercentage.toFixed(1)}%`);
      console.log(`   Abstain: ${abstainPercentage.toFixed(1)}%\n`);
    }

    // Save vote info
    const voteInfo = {
      network,
      creator: creatorPubkey.toString(),
      voter: wallet.publicKey.toString(),
      proposalId,
      votePda: votePda.toString(),
      choice,
      votingPower: voteRecord.votingPower.toString(),
      timestamp: new Date().toISOString(),
      transaction: tx,
    };

    const infoPath = path.join(
      __dirname,
      `../config/vote-${proposalId}-${wallet.publicKey.toString().slice(0, 8)}.json`
    );
    fs.writeFileSync(infoPath, JSON.stringify(voteInfo, null, 2));
    console.log("📄 Vote info saved to:", infoPath);

    // Display explorer link
    const explorerUrl = getExplorerUrl(tx, "tx", network);
    console.log("🔗 Explorer:", explorerUrl, "\n");

    console.log("✅ Voting complete!");
    console.log("\nNext steps:");
    console.log("1. Other members can vote with cast-vote.ts");
    console.log("2. Wait for voting period to end");
    console.log(`3. Finalize with scripts/finalize-proposal.ts --proposal ${proposalId}\n`);
  } catch (error: any) {
    console.error("❌ Error casting vote:", error);

    if (error.message?.includes("AlreadyVoted")) {
      console.log("\n💡 Tip: You have already voted on this proposal");
    } else if (error.message?.includes("MembershipExpired")) {
      console.log("\n💡 Tip: Your membership has expired");
    } else if (error.message?.includes("ProposalNotActive")) {
      console.log("\n💡 Tip: Proposal is not active for voting");
    }

    process.exit(1);
  }
}

function getVotingPower(tier: string): number {
  const power: Record<string, number> = { bronze: 1, silver: 3, gold: 5 };
  return power[tier] || 1;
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
