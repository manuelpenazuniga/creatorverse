/**
 * Create Creator Profile Script
 *
 * Creates a new creator profile on-chain with governance configuration.
 * This is required before creators can mint memberships or upload content.
 *
 * Usage:
 *   ts-node scripts/create-creator.ts --network devnet
 *   ts-node scripts/create-creator.ts --network devnet --creator <KEYPAIR_PATH>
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

async function main() {
  // Parse arguments
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const creatorArg = args.find((arg) => arg.startsWith("--creator="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const creatorKeypairPath =
    creatorArg?.split("=")[1] ||
    path.join(process.env.HOME!, ".config/solana/id.json");

  console.log("\n👤 Create Creator Profile");
  console.log("=========================");
  console.log(`Network: ${network}\n`);

  // Load configuration
  const configPath = path.join(__dirname, `../config/deployment-${network}.json`);
  if (!fs.existsSync(configPath)) {
    console.error("❌ Deployment config not found. Run deploy.ts first.");
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  const programId = new PublicKey(config.programId);
  const platformPda = new PublicKey(config.platformPda);

  // Setup connection
  const connection = new Connection(NETWORKS[network], "confirmed");
  const creatorKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(creatorKeypairPath, "utf-8")))
  );
  const wallet = new Wallet(creatorKeypair);

  console.log(`Creator: ${wallet.publicKey.toString()}`);

  const balance = await connection.getBalance(wallet.publicKey);
  console.log(`Balance: ${balance / 1e9} SOL\n`);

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
    [Buffer.from("creator"), wallet.publicKey.toBuffer()],
    programId
  );

  const [governanceConfigPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("governance"), wallet.publicKey.toBuffer()],
    programId
  );

  console.log(`Creator Profile PDA: ${creatorProfilePda.toString()}`);
  console.log(`Governance Config PDA: ${governanceConfigPda.toString()}\n`);

  // Check if already exists
  try {
    const existingProfile = await program.account.creatorProfile.fetch(creatorProfilePda);
    console.log("⚠️  Creator profile already exists!");
    console.log(`   Name: ${existingProfile.name}`);
    console.log(`   Total Members: ${existingProfile.totalMembers.toString()}\n`);
    process.exit(0);
  } catch (error) {
    // Profile doesn't exist, continue
  }

  // Get creator information
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (query: string): Promise<string> => {
    return new Promise((resolve) => rl.question(query, resolve));
  };

  console.log("Enter creator profile information:\n");

  const name = await question("Name (max 50 chars): ");
  const bio = await question("Bio (max 200 chars): ");
  const imageUri = await question("Profile Image URI (IPFS/URL): ");
  const websiteUrl = await question("Website URL (optional): ");

  // Treasury (will receive membership payments)
  const treasuryKeypair = Keypair.generate();
  console.log(`\nGenerated Treasury: ${treasuryKeypair.publicKey.toString()}`);

  rl.close();

  // Tier pricing (in USDC, 6 decimals)
  const tierPricing = {
    bronze: new BN(10_000_000), // 10 USDC
    silver: new BN(25_000_000), // 25 USDC
    gold: new BN(50_000_000), // 50 USDC
  };

  console.log("\n📝 Creating creator profile...");

  try {
    // Create creator profile
    const tx1 = await program.methods
      .createCreatorProfile({
        name: name.slice(0, 50),
        bio: bio.slice(0, 200),
        imageUri: imageUri.slice(0, 200),
        websiteUrl: websiteUrl.slice(0, 200),
        tierPricing,
      })
      .accounts({
        platform: platformPda,
        creatorProfile: creatorProfilePda,
        creator: wallet.publicKey,
        treasury: treasuryKeypair.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("✅ Creator profile created!");
    console.log(`   Transaction: ${tx1}\n`);

    // Initialize governance
    console.log("🗳️  Initializing governance...");

    const tx2 = await program.methods
      .initializeGovernance({
        minProposalDuration: new BN(86400), // 1 day
        maxProposalDuration: new BN(2592000), // 30 days
        minQuorumPercentage: 10,
        votingPowerMultiplier: {
          bronze: 1,
          silver: 3,
          gold: 5,
        },
      })
      .accounts({
        creatorProfile: creatorProfilePda,
        governanceConfig: governanceConfigPda,
        creator: wallet.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("✅ Governance initialized!");
    console.log(`   Transaction: ${tx2}\n`);

    // Save creator config
    const creatorConfig = {
      network,
      creator: wallet.publicKey.toString(),
      creatorProfilePda: creatorProfilePda.toString(),
      governanceConfigPda: governanceConfigPda.toString(),
      treasury: treasuryKeypair.publicKey.toString(),
      name,
      bio,
      imageUri,
      websiteUrl,
      tierPricing: {
        bronze: "10 USDC",
        silver: "25 USDC",
        gold: "50 USDC",
      },
      createdAt: new Date().toISOString(),
    };

    const creatorConfigPath = path.join(
      __dirname,
      `../config/creator-${wallet.publicKey.toString().slice(0, 8)}.json`
    );
    fs.writeFileSync(creatorConfigPath, JSON.stringify(creatorConfig, null, 2));

    console.log("📄 Creator config saved to:", creatorConfigPath);

    // Save treasury keypair
    const treasuryPath = path.join(
      __dirname,
      `../config/treasury-${wallet.publicKey.toString().slice(0, 8)}.json`
    );
    fs.writeFileSync(treasuryPath, JSON.stringify(Array.from(treasuryKeypair.secretKey)));
    console.log("🔑 Treasury keypair saved to:", treasuryPath);
    console.log("   ⚠️  KEEP THIS SECURE!\n");

    // Display explorer links
    const explorer1 = getExplorerUrl(tx1, "tx", network);
    const explorer2 = getExplorerUrl(tx2, "tx", network);
    console.log("🔗 Explorer links:");
    console.log(`   Profile: ${explorer1}`);
    console.log(`   Governance: ${explorer2}\n`);

    console.log("✅ Creator setup complete!");
    console.log("\nNext steps:");
    console.log("1. Run scripts/mint-membership.ts to create test memberships");
    console.log("2. Run scripts/upload-content.ts to add gated content");
    console.log("3. Run scripts/create-proposal.ts to test governance\n");
  } catch (error) {
    console.error("❌ Error:", error);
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
