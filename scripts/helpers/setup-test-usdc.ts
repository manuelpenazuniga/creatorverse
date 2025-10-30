/**
 * Setup Test USDC Script
 *
 * Helper script to create a test USDC mint and fund test accounts on devnet.
 * This simulates USDC for payment testing without using real USDC.
 *
 * Usage:
 *   ts-node scripts/helpers/setup-test-usdc.ts --network devnet
 *   ts-node scripts/helpers/setup-test-usdc.ts --network devnet --amount 1000
 */

import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import fs from "fs";
import path from "path";

const NETWORKS = {
  devnet: "https://api.devnet.solana.com",
  localhost: "http://localhost:8899",
};

async function main() {
  const args = process.argv.slice(2);
  const networkArg = args.find((arg) => arg.startsWith("--network="));
  const amountArg = args.find((arg) => arg.startsWith("--amount="));

  const network = networkArg ? networkArg.split("=")[1] : "devnet";
  const amount = amountArg ? parseFloat(amountArg.split("=")[1]) : 1000; // Default 1000 USDC

  console.log("\n💵 Setup Test USDC");
  console.log("==================");
  console.log(`Network: ${network}`);
  console.log(`Amount: ${amount} USDC\n`);

  const connection = new Connection(NETWORKS[network], "confirmed");

  // Load authority keypair
  const authorityPath = path.join(process.env.HOME!, ".config/solana/id.json");
  const authorityKeypair = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync(authorityPath, "utf-8")))
  );

  console.log(`Authority: ${authorityKeypair.publicKey.toString()}`);

  const balance = await connection.getBalance(authorityKeypair.publicKey);
  console.log(`Balance: ${balance / 1e9} SOL\n`);

  if (balance < 0.5 * 1e9) {
    console.error("❌ Insufficient balance. Need at least 0.5 SOL");
    console.log("\nFor devnet, get SOL from faucet:");
    console.log(`solana airdrop 2 ${authorityKeypair.publicKey.toString()}\n`);
    process.exit(1);
  }

  console.log("🔨 Creating test USDC mint...");

  try {
    // Create mint with 6 decimals (like real USDC)
    const mint = await createMint(
      connection,
      authorityKeypair,
      authorityKeypair.publicKey,
      authorityKeypair.publicKey,
      6 // 6 decimals
    );

    console.log(`✅ Test USDC mint created: ${mint.toString()}\n`);

    // Create token account for authority
    console.log("💳 Creating token account...");

    const tokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      authorityKeypair,
      mint,
      authorityKeypair.publicKey
    );

    console.log(`✅ Token account: ${tokenAccount.address.toString()}\n`);

    // Mint tokens
    console.log(`🪙 Minting ${amount} test USDC...`);

    const amountLamports = amount * 1_000_000; // 6 decimals

    const mintTx = await mintTo(
      connection,
      authorityKeypair,
      mint,
      tokenAccount.address,
      authorityKeypair.publicKey,
      amountLamports
    );

    console.log(`✅ Minted ${amount} USDC`);
    console.log(`   Transaction: ${mintTx}\n`);

    // Save mint info
    const mintInfo = {
      network,
      mint: mint.toString(),
      decimals: 6,
      authority: authorityKeypair.publicKey.toString(),
      tokenAccount: tokenAccount.address.toString(),
      initialSupply: amount,
      createdAt: new Date().toISOString(),
    };

    const configDir = path.join(__dirname, "../../config");
    fs.mkdirSync(configDir, { recursive: true });

    const mintPath = path.join(configDir, `test-usdc-${network}.json`);
    fs.writeFileSync(mintPath, JSON.stringify(mintInfo, null, 2));

    console.log("📄 Test USDC config saved to:", mintPath);
    console.log("\n✅ Setup complete!");
    console.log("\nTo use this test USDC:");
    console.log("1. Update scripts to use this mint address");
    console.log(`2. Mint: ${mint.toString()}`);
    console.log("3. Fund other accounts with mintTo()\n");

    console.log("💡 Quick commands:");
    console.log(`# Check balance:`);
    console.log(`spl-token balance ${mint.toString()}\n`);
    console.log(`# Transfer to another account:`);
    console.log(`spl-token transfer ${mint.toString()} <AMOUNT> <RECIPIENT>\n`);
  } catch (error) {
    console.error("❌ Error:", error);
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
