/**
 * Finalize Proposal Script
 *
 * Finalizes a governance proposal after the voting period ends.
 * This is a permissionless operation - anyone can call it.
 * Determines if the proposal passed or was rejected based on votes and quorum.
 *
 * Usage:
 *   ts-node scripts/finalize-proposal.ts --network devnet --creator <CREATOR_PUBKEY> --proposal 0
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import fs from "fs";
import path from "path";

const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localhost: "http://localhost:8899",
};

async function main() {
  // Parse arguments
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const creatorArg = args.find((arg) => arg.startsWith("--creator="));
  const proposalArg = args.find((arg) => arg.startsWith("--proposal="));
  const finalizerArg = args.find((arg) => arg.startsWith("--finalizer="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const creatorPubkeyStr = creatorArg?.split("=")[1];
  const proposalId = proposalArg ? parseInt(proposalArg.split("=")[1]) : undefined;
  const finalizerKeypairPath =
    finalizerArg?.split("=")[1] || path.join(process.env.HOME!, ".config/solana/id.json");

  if (!creatorPubkeyStr) {
    console.error("❌ Missing --creator argument");
    process.exit(1);
  }

  if (proposalId === undefined) {
    console.error("❌ Missing --proposal argument");
    console.log("Usage: ts-node scripts/finalize-proposal.ts --creator <PUBKEY> --proposal <ID>");
    process.exit(1);
  }

  console.log("\n🏁 Finalize Proposal");
  console.log("====================");
  console.log(`Network: ${network}`);
  console.log(`Proposal ID: ${proposalId}\n`);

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
  const finalizerKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(finalizerKeypairPath, "utf-8")))
  );
  const wallet = new Wallet(finalizerKeypair);

  console.log(`Creator: ${creatorPubkey.toString()}`);
  console.log(`Finalizer: ${wallet.publicKey.toString()}`);
  console.log("   (Anyone can finalize - this is permissionless)\n");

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

  const [creatorProfilePda] = PublicKey.findProgramAddressSync(
    [Buffer.from("creator"), creatorPubkey.toBuffer()],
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

  console.log(`Proposal PDA: ${proposalPda.toString()}\n`);

  // Fetch proposal
  let proposal;
  try {
    proposal = await program.account.proposal.fetch(proposalPda);

    console.log(`📋 Proposal: "${proposal.title}"`);
    console.log(`   Category: ${Object.keys(proposal.category)[0]}`);
    console.log(`   Status: ${Object.keys(proposal.status)[0]}`);
    console.log(`   Quorum Required: ${proposal.quorumPercentage}%`);
    console.log(`   Voting Ends: ${new Date(proposal.votingEndTime.toNumber() * 1000)}\n`);

    // Check if already finalized
    const status = Object.keys(proposal.status)[0];
    if (status !== "active") {
      console.log(`⚠️  Proposal already finalized with status: ${status.toUpperCase()}`);
      process.exit(0);
    }

    // Check if voting period has ended
    const currentTime = Date.now() / 1000;
    if (currentTime < proposal.votingEndTime.toNumber()) {
      const timeRemaining = proposal.votingEndTime.toNumber() - currentTime;
      const hoursRemaining = Math.floor(timeRemaining / 3600);
      const minutesRemaining = Math.floor((timeRemaining % 3600) / 60);

      console.error("❌ Voting period has not ended yet!");
      console.error(`   Time remaining: ${hoursRemaining}h ${minutesRemaining}m`);
      console.error(`   Ends at: ${new Date(proposal.votingEndTime.toNumber() * 1000)}\n`);
      process.exit(1);
    }

    console.log("✅ Voting period has ended\n");
  } catch (error) {
    console.error("❌ Proposal not found.");
    process.exit(1);
  }

  // Display vote tallies
  console.log("📊 Final Vote Tallies:");
  console.log(`   For: ${proposal.votesFor.toString()}`);
  console.log(`   Against: ${proposal.votesAgainst.toString()}`);
  console.log(`   Abstain: ${proposal.votesAbstain.toString()}\n`);

  const totalVotes =
    proposal.votesFor + proposal.votesAgainst + proposal.votesAbstain;

  if (totalVotes > 0) {
    const forPercentage = (proposal.votesFor / totalVotes) * 100;
    const againstPercentage = (proposal.votesAgainst / totalVotes) * 100;
    const abstainPercentage = (proposal.votesAbstain / totalVotes) * 100;

    console.log("📈 Vote Distribution:");
    console.log(`   For: ${forPercentage.toFixed(1)}%`);
    console.log(`   Against: ${againstPercentage.toFixed(1)}%`);
    console.log(`   Abstain: ${abstainPercentage.toFixed(1)}%\n`);
  } else {
    console.log("⚠️  No votes were cast on this proposal\n");
  }

  // Fetch creator profile for total voting power calculation
  const creatorProfile = await program.account.creatorProfile.fetch(creatorProfilePda);
  const totalPossibleVotingPower = calculateTotalVotingPower(creatorProfile);

  console.log("🔢 Voting Power Analysis:");
  console.log(`   Total Possible: ${totalPossibleVotingPower}`);
  console.log(`   Total Cast: ${totalVotes}`);

  if (totalPossibleVotingPower > 0) {
    const participationPercentage = (totalVotes / totalPossibleVotingPower) * 100;
    console.log(`   Participation: ${participationPercentage.toFixed(1)}%`);
    console.log(`   Quorum Met: ${participationPercentage >= proposal.quorumPercentage ? "✅ YES" : "❌ NO"}\n`);
  } else {
    console.log(`   Participation: N/A (no members)\n`);
  }

  // Predict outcome
  const willPass = proposal.votesFor > proposal.votesAgainst;
  console.log(`🎯 Predicted Outcome: ${willPass ? "PASS ✅" : "REJECT ❌"}\n`);

  console.log("🔨 Finalizing proposal...");

  try {
    const tx = await program.methods
      .finalizeProposal()
      .accounts({
        governanceConfig: governanceConfigPda,
        creatorProfile: creatorProfilePda,
        proposal: proposalPda,
        finalizer: wallet.publicKey,
      })
      .rpc();

    console.log("✅ Proposal finalized!");
    console.log(`   Transaction: ${tx}\n`);

    // Fetch updated proposal
    const finalizedProposal = await program.account.proposal.fetch(proposalPda);
    const finalStatus = Object.keys(finalizedProposal.status)[0];

    console.log("📋 Final Status:");
    console.log(`   ${finalStatus.toUpperCase()}`);
    console.log(`   Finalized At: ${new Date()}\n`);

    // Display final results
    console.log("📊 Final Results:");
    console.log(`   For: ${finalizedProposal.votesFor.toString()}`);
    console.log(`   Against: ${finalizedProposal.votesAgainst.toString()}`);
    console.log(`   Abstain: ${finalizedProposal.votesAbstain.toString()}\n`);

    // Save finalization info
    const finalizationInfo = {
      network,
      creator: creatorPubkey.toString(),
      finalizer: wallet.publicKey.toString(),
      proposalId,
      proposalPda: proposalPda.toString(),
      title: proposal.title,
      finalStatus,
      votesFor: finalizedProposal.votesFor.toString(),
      votesAgainst: finalizedProposal.votesAgainst.toString(),
      votesAbstain: finalizedProposal.votesAbstain.toString(),
      totalVotes: totalVotes.toString(),
      finalizedAt: new Date().toISOString(),
      transaction: tx,
    };

    const infoPath = path.join(
      __dirname,
      `../config/finalized-proposal-${proposalId}.json`
    );
    fs.writeFileSync(infoPath, JSON.stringify(finalizationInfo, null, 2));
    console.log("📄 Finalization info saved to:", infoPath);

    // Display explorer link
    const explorerUrl = getExplorerUrl(tx, "tx", network);
    console.log("🔗 Explorer:", explorerUrl, "\n");

    if (finalStatus === "passed") {
      console.log("🎉 Proposal PASSED!");
      console.log("\nNext steps:");
      console.log("1. Review the proposal requirements");
      console.log("2. Implement the proposed changes");
      console.log("3. Update community on execution\n");
    } else if (finalStatus === "rejected") {
      console.log("❌ Proposal REJECTED");
      console.log("\nThe proposal did not reach the required threshold.\n");
    }
  } catch (error: any) {
    console.error("❌ Error finalizing proposal:", error);

    if (error.message?.includes("VotingStillActive")) {
      console.log("\n💡 Tip: Voting period has not ended yet");
    } else if (error.message?.includes("ProposalAlreadyFinalized")) {
      console.log("\n💡 Tip: Proposal has already been finalized");
    }

    process.exit(1);
  }
}

function calculateTotalVotingPower(creatorProfile: any): number {
  const bronze = creatorProfile.bronzeCount * 1;
  const silver = creatorProfile.silverCount * 3;
  const gold = creatorProfile.goldCount * 5;
  return bronze + silver + gold;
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
