/**
 * Process Payment Script
 *
 * Simulates a USDC payment for membership with automatic fee splitting.
 * Tests the payment processing instruction with proper USDC transfers.
 *
 * Usage:
 *   ts-node scripts/process-payment.ts --network devnet --creator <CREATOR_PUBKEY>
 *   ts-node scripts/process-payment.ts --network devnet --creator <CREATOR_PUBKEY> --amount 10
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet, BN } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  mintTo,
  getAccount,
} from "@solana/spl-token";
import fs from "fs";
import path from "path";

const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localhost: "http://localhost:8899",
};

// USDC Mint (Devnet - you'll need to use a test USDC mint)
const USDC_MINT_DEVNET = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

async function main() {
  // Parse arguments
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const creatorArg = args.find((arg) => arg.startsWith("--creator="));
  const amountArg = args.find((arg) => arg.startsWith("--amount="));
  const memberArg = args.find((arg) => arg.startsWith("--member="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const creatorPubkeyStr = creatorArg?.split("=")[1];
  const amount = amountArg ? parseFloat(amountArg.split("=")[1]) : 10; // Default 10 USDC
  const memberKeypairPath =
    memberArg?.split("=")[1] || path.join(process.env.HOME!, ".config/solana/id.json");

  if (!creatorPubkeyStr) {
    console.error("❌ Missing --creator argument");
    process.exit(1);
  }

  console.log("\n💰 Process USDC Payment");
  console.log("=======================");
  console.log(`Network: ${network}`);
  console.log(`Amount: ${amount} USDC\n`);

  // Load config
  const configPath = path.join(__dirname, `../config/deployment-${network}.json`);
  if (!fs.existsSync(configPath)) {
    console.error("❌ Deployment config not found.");
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  const programId = new PublicKey(config.programId);
  const platformPda = new PublicKey(config.platformPda);
  const creatorPubkey = new PublicKey(creatorPubkeyStr);

  // For devnet, we'll use a test USDC mint
  const usdcMint = USDC_MINT_DEVNET;

  // Setup connection
  const connection = new Connection(NETWORKS[network], "confirmed");
  const memberKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(memberKeypairPath, "utf-8")))
  );
  const wallet = new Wallet(memberKeypair);

  console.log(`Creator: ${creatorPubkey.toString()}`);
  console.log(`Member: ${wallet.publicKey.toString()}`);
  console.log(`USDC Mint: ${usdcMint.toString()}\n`);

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

  // Verify membership exists
  try {
    const membership = await program.account.membership.fetch(membershipPda);
    console.log(`✅ Membership found: ${Object.keys(membership.tier)[0].toUpperCase()}\n`);
  } catch (error) {
    console.error("❌ Membership not found. Run mint-membership.ts first.");
    process.exit(1);
  }

  // Fetch platform and creator data
  const platform = await program.account.platform.fetch(platformPda);
  const creatorProfile = await program.account.creatorProfile.fetch(creatorProfilePda);

  console.log("📊 Fee Configuration:");
  console.log(`   Platform Fee: ${platform.platformFeeBps / 100}%`);

  const amountLamports = new BN(amount * 1_000_000); // Convert to 6 decimals
  const platformFee = amountLamports.mul(new BN(platform.platformFeeBps)).div(new BN(10000));
  const creatorAmount = amountLamports.sub(platformFee);

  console.log(`   Platform Amount: ${platformFee.toNumber() / 1_000_000} USDC`);
  console.log(`   Creator Amount: ${creatorAmount.toNumber() / 1_000_000} USDC\n`);

  // Get token accounts
  const memberUsdcAccount = await getAssociatedTokenAddress(usdcMint, wallet.publicKey);
  const creatorUsdcAccount = await getAssociatedTokenAddress(
    usdcMint,
    creatorProfile.treasury
  );
  const platformUsdcAccount = await getAssociatedTokenAddress(usdcMint, platform.treasury);

  console.log("💳 Token Accounts:");
  console.log(`   Member: ${memberUsdcAccount.toString()}`);
  console.log(`   Creator: ${creatorUsdcAccount.toString()}`);
  console.log(`   Platform: ${platformUsdcAccount.toString()}\n`);

  // Check if member has USDC
  console.log("🔍 Checking USDC balances...");
  try {
    const memberAccount = await getAccount(connection, memberUsdcAccount);
    const memberBalance = Number(memberAccount.amount) / 1_000_000;
    console.log(`   Member USDC: ${memberBalance} USDC`);

    if (memberBalance < amount) {
      console.warn(`\n⚠️  Warning: Insufficient USDC balance!`);
      console.warn(`   Need ${amount} USDC but have ${memberBalance} USDC`);
      console.warn(`\n   For devnet testing, you can:`);
      console.warn(`   1. Use a USDC faucet if available`);
      console.warn(`   2. Mint test USDC tokens`);
      console.warn(`   3. Simulate with a smaller amount\n`);
      process.exit(1);
    }
  } catch (error) {
    console.error("❌ Member USDC account not found or insufficient balance");
    console.log("\nTo create and fund USDC account on devnet:");
    console.log("1. Create ATA: spl-token create-account <USDC_MINT>");
    console.log("2. Mint test USDC (if you control the mint)\n");
    process.exit(1);
  }

  // Generate payment ID
  const paymentId = new BN(Date.now());
  const [paymentRecordPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("payment"),
      membershipPda.toBuffer(),
      paymentId.toArrayLike(Buffer, "le", 8),
    ],
    programId
  );

  console.log(`Payment Record PDA: ${paymentRecordPda.toString()}\n`);

  console.log("💸 Processing payment...");

  try {
    const tx = await program.methods
      .processPayment({
        paymentId,
        paymentType: { initial: {} },
        expectedAmount: amountLamports,
      })
      .accounts({
        platform: platformPda,
        creatorProfile: creatorProfilePda,
        creator: creatorPubkey,
        membership: membershipPda,
        paymentRecord: paymentRecordPda,
        memberUsdcAccount,
        creatorUsdcAccount,
        platformUsdcAccount,
        usdcMint,
        member: wallet.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("✅ Payment processed!");
    console.log(`   Transaction: ${tx}\n`);

    // Fetch payment record
    const paymentRecord = await program.account.paymentRecord.fetch(paymentRecordPda);

    console.log("📋 Payment Record:");
    console.log(`   Payment ID: ${paymentRecord.paymentId.toString()}`);
    console.log(`   Amount: ${paymentRecord.amount.toNumber() / 1_000_000} USDC`);
    console.log(`   Type: ${Object.keys(paymentRecord.paymentType)[0]}`);
    console.log(`   Timestamp: ${new Date(paymentRecord.timestamp.toNumber() * 1000)}\n`);

    // Check updated balances
    console.log("💰 Updated Balances:");
    try {
      const updatedMemberAccount = await getAccount(connection, memberUsdcAccount);
      const updatedCreatorAccount = await getAccount(connection, creatorUsdcAccount);
      const updatedPlatformAccount = await getAccount(connection, platformUsdcAccount);

      console.log(`   Member: ${Number(updatedMemberAccount.amount) / 1_000_000} USDC`);
      console.log(`   Creator: ${Number(updatedCreatorAccount.amount) / 1_000_000} USDC`);
      console.log(
        `   Platform: ${Number(updatedPlatformAccount.amount) / 1_000_000} USDC\n`
      );
    } catch (error) {
      console.log("   (Unable to fetch updated balances)\n");
    }

    // Save payment info
    const paymentInfo = {
      network,
      creator: creatorPubkey.toString(),
      member: wallet.publicKey.toString(),
      paymentRecordPda: paymentRecordPda.toString(),
      paymentId: paymentId.toString(),
      amount: `${amount} USDC`,
      platformFee: `${platformFee.toNumber() / 1_000_000} USDC`,
      creatorAmount: `${creatorAmount.toNumber() / 1_000_000} USDC`,
      timestamp: new Date().toISOString(),
      transaction: tx,
    };

    const infoPath = path.join(
      __dirname,
      `../config/payment-${paymentId.toString().slice(0, 8)}.json`
    );
    fs.writeFileSync(infoPath, JSON.stringify(paymentInfo, null, 2));
    console.log("📄 Payment info saved to:", infoPath);

    // Display explorer link
    const explorerUrl = getExplorerUrl(tx, "tx", network);
    console.log("🔗 Explorer:", explorerUrl, "\n");

    console.log("✅ Payment test complete!");
    console.log("\nNext steps:");
    console.log("1. Verify USDC balances with spl-token accounts");
    console.log("2. Run scripts/setup-escrow.ts to test subscriptions");
    console.log("3. Run scripts/access-content.ts to test content access\n");
  } catch (error: any) {
    console.error("❌ Error processing payment:", error);

    if (error.message?.includes("insufficient funds")) {
      console.log("\n💡 Tip: Ensure member USDC account has sufficient balance");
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
