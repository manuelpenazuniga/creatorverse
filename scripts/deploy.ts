/**
 * Deployment Script
 *
 * Deploys the Creatorverse program to Devnet/Mainnet and initializes
 * the platform account with configuration.
 *
 * Usage:
 *   ts-node scripts/deploy.ts --network devnet
 *   ts-node scripts/deploy.ts --network mainnet
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import fs from "fs";
import path from "path";

// Configuration
const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localhost: "http://localhost:8899",
};

const PROGRAM_KEYPAIR_PATH = path.join(__dirname, "../target/deploy/creatorverse-keypair.json");
const AUTHORITY_KEYPAIR_PATH = path.join(
  process.env.HOME!,
  ".config/solana/id.json"
);

async function main() {
  // Parse command line arguments
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const network = networkArg ? networkArg.split("=")[1] : "devnet";

  if (!["devnet", "mainnet", "localhost"].includes(network)) {
    console.error("Invalid network. Use: devnet, mainnet, or localhost");
    process.exit(1);
  }

  console.log("\n🚀 Creatorverse Deployment Script");
  console.log("==================================");
  console.log(`Network: ${network}`);
  console.log(`RPC: ${NETWORKS[network]}\n`);

  // Setup connection and wallet
  const connection = new Connection(NETWORKS[network], "confirmed");
  const authorityKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(AUTHORITY_KEYPAIR_PATH, "utf-8")))
  );
  const wallet = new Wallet(authorityKeypair);

  console.log(`Authority: ${wallet.publicKey.toString()}`);

  // Check balance
  const balance = await connection.getBalance(wallet.publicKey);
  console.log(`Balance: ${balance / 1e9} SOL\n`);

  if (balance < 5 * 1e9) {
    console.warn("⚠️  Warning: Low balance. Deployment may fail.");
    console.warn("   Please ensure you have at least 5 SOL for rent and fees.\n");
  }

  // Load program keypair
  let programKeypair: Keypair;
  try {
    const programKeypairData = JSON.parse(fs.readFileSync(PROGRAM_KEYPAIR_PATH, "utf-8"));
    programKeypair = Keypair.fromSecretKey(new Uint8Array(programKeypairData));
  } catch (error) {
    console.error("❌ Program keypair not found. Run 'anchor build' first.");
    process.exit(1);
  }

  const programId = programKeypair.publicKey;
  console.log(`Program ID: ${programId.toString()}\n`);

  // Setup Anchor provider
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  anchor.setProvider(provider);

  // Load IDL
  const idlPath = path.join(__dirname, "../target/idl/creatorverse.json");
  const idl = JSON.parse(fs.readFileSync(idlPath, "utf-8"));
  const program = new Program(idl, provider);

  // Step 1: Deploy program
  console.log("📦 Step 1: Deploying program...");
  console.log("   (This should be done via 'anchor deploy' command)");
  console.log(`   Run: anchor deploy --provider.cluster ${network}\n`);

  // Wait for user confirmation
  console.log("   Press Enter after deploying with 'anchor deploy'...");
  await waitForEnter();

  // Step 2: Verify program deployment
  console.log("🔍 Step 2: Verifying program deployment...");
  try {
    const programAccount = await connection.getAccountInfo(programId);
    if (!programAccount) {
      console.error("❌ Program not found on-chain. Deployment failed.");
      process.exit(1);
    }
    console.log("✅ Program deployed successfully!\n");
  } catch (error) {
    console.error("❌ Error verifying program:", error);
    process.exit(1);
  }

  // Step 3: Initialize platform
  console.log("🏗️  Step 3: Initializing platform...");

  const [platformPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("platform")],
    programId
  );

  console.log(`Platform PDA: ${platformPda.toString()}`);

  // Check if platform already initialized
  try {
    const platformAccount = await program.account.platform.fetch(platformPda);
    console.log("⚠️  Platform already initialized!");
    console.log(`   Authority: ${platformAccount.authority.toString()}`);
    console.log(`   Platform Fee: ${platformAccount.platformFeeBps / 100}%`);
    console.log(`   Treasury: ${platformAccount.treasury.toString()}\n`);

    console.log("Do you want to re-initialize? (y/N):");
    const answer = await waitForInput();
    if (answer.toLowerCase() !== "y") {
      console.log("Skipping platform initialization.\n");
      return;
    }
  } catch (error) {
    // Platform not initialized yet, proceed
  }

  // Create treasury keypair (or use existing)
  const treasuryKeypair = Keypair.generate();
  console.log(`Treasury: ${treasuryKeypair.publicKey.toString()}`);

  // Platform fee: 5% (500 basis points)
  const platformFeeBps = 500;

  try {
    const tx = await program.methods
      .initializePlatform({
        platformFeeBps,
      })
      .accounts({
        platform: platformPda,
        authority: wallet.publicKey,
        treasury: treasuryKeypair.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("✅ Platform initialized!");
    console.log(`   Transaction: ${tx}\n`);

    // Save configuration
    const config = {
      network,
      programId: programId.toString(),
      platformPda: platformPda.toString(),
      authority: wallet.publicKey.toString(),
      treasury: treasuryKeypair.publicKey.toString(),
      platformFeeBps,
      deployedAt: new Date().toISOString(),
    };

    const configPath = path.join(__dirname, `../config/deployment-${network}.json`);
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

    console.log("📄 Configuration saved to:", configPath);

    // Save treasury keypair
    const treasuryPath = path.join(__dirname, `../config/treasury-${network}.json`);
    fs.writeFileSync(
      treasuryPath,
      JSON.stringify(Array.from(treasuryKeypair.secretKey))
    );
    console.log("🔑 Treasury keypair saved to:", treasuryPath);
    console.log("   ⚠️  KEEP THIS SECURE!\n");

    // Display explorer link
    const explorerUrl = getExplorerUrl(tx, "tx", network);
    console.log("🔗 Explorer:", explorerUrl);
  } catch (error) {
    console.error("❌ Error initializing platform:", error);
    process.exit(1);
  }

  console.log("\n✅ Deployment complete!");
  console.log("\nNext steps:");
  console.log("1. Update frontend .env with NEXT_PUBLIC_PROGRAM_ID");
  console.log("2. Copy IDL to frontend: cp target/idl/creatorverse.json frontend/public/");
  console.log("3. Run test scripts to verify functionality");
  console.log("4. Create first creator profile with scripts/create-creator.ts\n");
}

// Helper: Wait for Enter key
function waitForEnter(): Promise<void> {
  return new Promise((resolve) => {
    process.stdin.once("data", () => resolve());
  });
}

// Helper: Wait for user input
function waitForInput(): Promise<string> {
  return new Promise((resolve) => {
    process.stdin.once("data", (data) => {
      resolve(data.toString().trim());
    });
  });
}

// Helper: Get explorer URL
function getExplorerUrl(
  signature: string,
  type: "tx" | "address",
  network: string
): string {
  const cluster = network === "mainnet" ? "" : `?cluster=${network}`;
  return `https://explorer.solana.com/${type}/${signature}${cluster}`;
}

// Run main
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
