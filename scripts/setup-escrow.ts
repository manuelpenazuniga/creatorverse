/**
 * Setup Escrow Script
 *
 * Sets up a payment escrow for automatic membership renewals (subscription model).
 * Deposits USDC into escrow for recurring payments over multiple months.
 *
 * Usage:
 *   ts-node scripts/setup-escrow.ts --network devnet --creator <CREATOR_PUBKEY>
 *   ts-node scripts/setup-escrow.ts --network devnet --creator <CREATOR_PUBKEY> --months 6
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet, BN } from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  getAccount,
} from "@solana/spl-token";
import fs from "fs";
import path from "path";

const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localhost: "http://localhost:8899",
};

const USDC_MINT_DEVNET = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

async function main() {
  // Parse arguments
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const creatorArg = args.find((arg) => arg.startsWith("--creator="));
  const monthsArg = args.find((arg) => arg.startsWith("--months="));
  const memberArg = args.find((arg) => arg.startsWith("--member="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const creatorPubkeyStr = creatorArg?.split("=")[1];
  const months = monthsArg ? parseInt(monthsArg.split("=")[1]) : 6; // Default 6 months
  const memberKeypairPath =
    memberArg?.split("=")[1] || path.join(process.env.HOME!, ".config/solana/id.json");

  if (!creatorPubkeyStr) {
    console.error("❌ Missing --creator argument");
    process.exit(1);
  }

  console.log("\n🔒 Setup Payment Escrow (Subscription)");
  console.log("=======================================");
  console.log(`Network: ${network}`);
  console.log(`Duration: ${months} months\n`);

  // Load config
  const configPath = path.join(__dirname, `../config/deployment-${network}.json`);
  if (!fs.existsSync(configPath)) {
    console.error("❌ Deployment config not found.");
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  const programId = new PublicKey(config.programId);
  const creatorPubkey = new PublicKey(creatorPubkeyStr);
  const usdcMint = USDC_MINT_DEVNET;

  // Setup connection
  const connection = new Connection(NETWORKS[network], "confirmed");
  const memberKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(memberKeypairPath, "utf-8")))
  );
  const wallet = new Wallet(memberKeypair);

  console.log(`Creator: ${creatorPubkey.toString()}`);
  console.log(`Member: ${wallet.publicKey.toString()}\n`);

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

  const [escrowPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("escrow"), membershipPda.toBuffer()],
    programId
  );

  console.log(`Membership PDA: ${membershipPda.toString()}`);
  console.log(`Escrow PDA: ${escrowPda.toString()}\n`);

  // Verify membership exists
  let membership;
  try {
    membership = await program.account.membership.fetch(membershipPda);
    const tier = Object.keys(membership.tier)[0];
    console.log(`✅ Membership found: ${tier.toUpperCase()}\n`);
  } catch (error) {
    console.error("❌ Membership not found. Run mint-membership.ts first.");
    process.exit(1);
  }

  // Check if escrow already exists
  try {
    const existingEscrow = await program.account.paymentEscrow.fetch(escrowPda);
    console.log("⚠️  Escrow already exists!");
    console.log(`   Balance: ${existingEscrow.escrowBalance.toNumber() / 1_000_000} USDC`);
    console.log(`   Payment Amount: ${existingEscrow.paymentAmount.toNumber() / 1_000_000} USDC`);
    console.log(`   Active: ${existingEscrow.isActive}\n`);
    process.exit(0);
  } catch (error) {
    // Escrow doesn't exist, continue
  }

  // Get tier pricing from creator profile
  const creatorProfile = await program.account.creatorProfile.fetch(creatorProfilePda);
  const tier = Object.keys(membership.tier)[0];
  const tierPricing = creatorProfile.tierPricing;

  let monthlyAmount: BN;
  if (tier === "bronze") {
    monthlyAmount = tierPricing.bronze;
  } else if (tier === "silver") {
    monthlyAmount = tierPricing.silver;
  } else {
    monthlyAmount = tierPricing.gold;
  }

  const depositAmount = monthlyAmount.mul(new BN(months));
  const paymentInterval = new BN(30 * 24 * 60 * 60); // 30 days

  console.log("💰 Escrow Details:");
  console.log(`   Monthly Payment: ${monthlyAmount.toNumber() / 1_000_000} USDC`);
  console.log(`   Total Deposit: ${depositAmount.toNumber() / 1_000_000} USDC`);
  console.log(`   Payment Interval: 30 days`);
  console.log(`   Number of Renewals: ${months}\n`);

  // Get token accounts
  const memberUsdcAccount = await getAssociatedTokenAddress(usdcMint, wallet.publicKey);
  const escrowUsdcAccount = await getAssociatedTokenAddress(usdcMint, escrowPda, true);

  console.log("💳 Token Accounts:");
  console.log(`   Member: ${memberUsdcAccount.toString()}`);
  console.log(`   Escrow: ${escrowUsdcAccount.toString()}\n`);

  // Check member USDC balance
  try {
    const memberAccount = await getAccount(connection, memberUsdcAccount);
    const memberBalance = Number(memberAccount.amount) / 1_000_000;
    const requiredAmount = depositAmount.toNumber() / 1_000_000;

    console.log(`💵 Member USDC Balance: ${memberBalance} USDC`);

    if (memberBalance < requiredAmount) {
      console.error(`\n❌ Insufficient balance!`);
      console.error(`   Need: ${requiredAmount} USDC`);
      console.error(`   Have: ${memberBalance} USDC\n`);
      process.exit(1);
    }
  } catch (error) {
    console.error("❌ Member USDC account not found");
    process.exit(1);
  }

  console.log("\n🔨 Setting up escrow...");

  try {
    const tx = await program.methods
      .setupEscrow({
        depositAmount,
        paymentInterval,
      })
      .accounts({
        creatorProfile: creatorProfilePda,
        creator: creatorPubkey,
        membership: membershipPda,
        paymentEscrow: escrowPda,
        escrowUsdcAccount,
        memberUsdcAccount,
        usdcMint,
        member: wallet.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .rpc();

    console.log("✅ Escrow setup complete!");
    console.log(`   Transaction: ${tx}\n`);

    // Fetch escrow details
    const escrow = await program.account.paymentEscrow.fetch(escrowPda);

    console.log("📋 Escrow Details:");
    console.log(`   Balance: ${escrow.escrowBalance.toNumber() / 1_000_000} USDC`);
    console.log(`   Payment Amount: ${escrow.paymentAmount.toNumber() / 1_000_000} USDC`);
    console.log(`   Next Payment: ${new Date(escrow.nextPaymentTime.toNumber() * 1000)}`);
    console.log(`   Active: ${escrow.isActive}\n`);

    // Check updated member balance
    const updatedMemberAccount = await getAccount(connection, memberUsdcAccount);
    console.log(
      `💰 Updated Member Balance: ${Number(updatedMemberAccount.amount) / 1_000_000} USDC\n`
    );

    // Save escrow info
    const escrowInfo = {
      network,
      creator: creatorPubkey.toString(),
      member: wallet.publicKey.toString(),
      escrowPda: escrowPda.toString(),
      depositAmount: `${depositAmount.toNumber() / 1_000_000} USDC`,
      monthlyAmount: `${monthlyAmount.toNumber() / 1_000_000} USDC`,
      months,
      nextPayment: new Date(escrow.nextPaymentTime.toNumber() * 1000).toISOString(),
      createdAt: new Date().toISOString(),
      transaction: tx,
    };

    const infoPath = path.join(
      __dirname,
      `../config/escrow-${wallet.publicKey.toString().slice(0, 8)}.json`
    );
    fs.writeFileSync(infoPath, JSON.stringify(escrowInfo, null, 2));
    console.log("📄 Escrow info saved to:", infoPath);

    // Display explorer link
    const explorerUrl = getExplorerUrl(tx, "tx", network);
    console.log("🔗 Explorer:", explorerUrl, "\n");

    console.log("✅ Subscription setup complete!");
    console.log("\nNext steps:");
    console.log("1. Wait for payment interval to pass (30 days)");
    console.log("2. Run scripts/process-escrow-payment.ts to trigger renewal");
    console.log("3. Monitor escrow balance with scripts/check-escrow.ts\n");
  } catch (error) {
    console.error("❌ Error setting up escrow:", error);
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
