# Metaplex Integration Guide for Creatorverse NFT Memberships

## Overview

This guide explains how to integrate Metaplex standards for enhanced NFT metadata and marketplace compatibility. Metaplex provides the de facto standard for NFT metadata on Solana.

## Why Use Metaplex?

1. **Standard Metadata Format**: Industry-standard JSON schema for NFT attributes
2. **Marketplace Compatibility**: Integration with Magic Eden, OpenSea, Tensor, etc.
3. **Rich Metadata**: Support for images, animations, attributes, and traits
4. **Verified Collections**: Group membership NFTs into verified collections
5. **Royalty Enforcement**: Built-in creator royalty support

## Metaplex Metadata Standard

### JSON Metadata Structure

Each membership tier should have metadata hosted on IPFS or Arweave:

```json
{
  "name": "Creatorverse Gold Membership",
  "symbol": "CVGOLD",
  "description": "Gold tier membership providing full access to creator content and 5x voting power",
  "image": "https://arweave.net/[hash]/gold-membership.png",
  "animation_url": "https://arweave.net/[hash]/gold-animation.mp4",
  "external_url": "https://creatorverse.io/membership/gold",
  "attributes": [
    {
      "trait_type": "Tier",
      "value": "Gold"
    },
    {
      "trait_type": "Voting Power",
      "value": "5"
    },
    {
      "trait_type": "Content Access",
      "value": "Full"
    },
    {
      "trait_type": "Creator",
      "value": "Creator Name"
    },
    {
      "trait_type": "Expiry Date",
      "display_type": "date",
      "value": 1735689600
    },
    {
      "trait_type": "Renewal Count",
      "display_type": "number",
      "value": 0
    }
  ],
  "properties": {
    "files": [
      {
        "uri": "https://arweave.net/[hash]/gold-membership.png",
        "type": "image/png"
      }
    ],
    "category": "image",
    "creators": [
      {
        "address": "CreatorWalletAddress",
        "share": 95
      },
      {
        "address": "PlatformWalletAddress",
        "share": 5
      }
    ]
  }
}
```

### Tier-Specific Metadata Templates

#### Bronze Tier
- **Color Scheme**: Bronze/copper tones
- **Voting Power**: 1x
- **Badge Design**: Basic tier badge
- **Attributes**: Bronze tier, limited access

#### Silver Tier
- **Color Scheme**: Silver/gray tones
- **Voting Power**: 3x
- **Badge Design**: Enhanced tier badge
- **Attributes**: Silver tier, enhanced access

#### Gold Tier
- **Color Scheme**: Gold/yellow tones
- **Voting Power**: 5x
- **Badge Design**: Premium tier badge with animations
- **Attributes**: Gold tier, full access

## Implementation Steps

### 1. Add Metaplex Dependencies

Update `Cargo.toml`:

```toml
[dependencies]
anchor-lang = "0.31.1"
anchor-spl = "0.31.1"
mpl-token-metadata = "4.1.2"
```

### 2. Create Metaplex Metadata Account

Add to `mint_membership.rs`:

```rust
use mpl_token_metadata::{
    instructions::{CreateMetadataAccountV3, CreateMetadataAccountV3InstructionArgs},
    types::{DataV2, Creator},
};
use anchor_spl::metadata::{
    Metadata,
    MetadataAccount,
    create_metadata_accounts_v3,
};

#[derive(Accounts)]
#[instruction(tier: MembershipTier)]
pub struct MintMembership<'info> {
    // ... existing accounts ...

    /// Metaplex metadata account
    #[account(
        mut,
        seeds = [
            b"metadata",
            mpl_token_metadata::ID.as_ref(),
            mint.key().as_ref(),
        ],
        seeds::program = mpl_token_metadata::ID,
        bump,
    )]
    /// CHECK: This account is initialized by Metaplex
    pub metadata_account: UncheckedAccount<'info>,

    /// Metaplex Token Metadata Program
    /// CHECK: This is the Metaplex program ID
    #[account(address = mpl_token_metadata::ID)]
    pub token_metadata_program: AccountInfo<'info>,
}
```

### 3. Create Metadata When Minting

```rust
// After minting the NFT, create Metaplex metadata
let creators = vec![
    Creator {
        address: ctx.accounts.creator.key(),
        verified: false,  // Creator must verify separately
        share: 95,
    },
    Creator {
        address: ctx.accounts.platform.treasury,
        verified: false,
        share: 5,
    },
];

let metadata_data = DataV2 {
    name: format!("Creatorverse {} Membership", params.tier.as_str()),
    symbol: format!("CV{}", match params.tier {
        MembershipTier::Bronze => "BRZ",
        MembershipTier::Silver => "SLV",
        MembershipTier::Gold => "GLD",
    }),
    uri: params.metadata_uri.clone(),  // Points to JSON metadata
    seller_fee_basis_points: 500,  // 5% royalty
    creators: Some(creators),
    collection: None,  // Can add collection later
    uses: None,
};

// Create metadata account using CPI
let create_metadata_ix = create_metadata_accounts_v3(
    ctx.accounts.token_metadata_program.key(),
    ctx.accounts.metadata_account.key(),
    ctx.accounts.mint.key(),
    membership.key(),  // Mint authority
    ctx.accounts.member.key(),  // Payer
    membership.key(),  // Update authority
    metadata_data.name,
    metadata_data.symbol,
    metadata_data.uri,
    Some(creators),
    metadata_data.seller_fee_basis_points,
    true,  // Update authority is signer
    true,  // Is mutable
    None,  // Collection
    None,  // Uses
    None,  // Collection details
);
```

### 4. Create Collection NFT (Optional but Recommended)

Collections group all membership NFTs together:

```rust
// Create a master collection NFT for each creator
pub fn create_membership_collection(
    ctx: Context<CreateCollection>,
    name: String,
    symbol: String,
    uri: String,
) -> Result<()> {
    // Create collection mint
    // Create collection metadata
    // Mark as collection NFT
    // All membership NFTs will reference this collection
}
```

### 5. Update Metadata on Renewal

When membership is renewed, update the metadata to reflect new expiry:

```rust
use mpl_token_metadata::instructions::UpdateMetadataAccountV2;

pub fn update_membership_metadata(
    ctx: Context<UpdateMetadata>,
    new_uri: String,  // Updated JSON with new expiry date
) -> Result<()> {
    // Update the metadata account with new URI
    // New URI should point to updated JSON with current expiry date
}
```

## Metadata Hosting Options

### Option 1: Arweave (Recommended)
- **Permanent storage**: Pay once, store forever
- **Cost**: ~$0.01 per 100KB
- **Tools**: Bundlr, arweave-js
- **Best for**: Production deployments

### Option 2: IPFS
- **Decentralized**: Content-addressed storage
- **Cost**: Variable (pinning services)
- **Tools**: Pinata, NFT.Storage, Web3.Storage
- **Best for**: Development and testing

### Option 3: Centralized Storage
- **Fast**: Low latency
- **Cost**: Minimal for small files
- **Tools**: AWS S3, Cloudflare R2
- **Best for**: Rapid prototyping (not recommended for production)

## Metadata Upload Script Example

```typescript
import { Bundlr } from "@bundlr-network/client";
import fs from "fs";

async function uploadMetadata(tier: string, creatorName: string) {
  const bundlr = new Bundlr(
    "https://node1.bundlr.network",
    "solana",
    wallet.privateKey
  );

  // Upload image first
  const imageData = fs.readFileSync(`./assets/${tier}-badge.png`);
  const imageTx = await bundlr.upload(imageData, {
    tags: [{ name: "Content-Type", value: "image/png" }],
  });
  const imageUrl = `https://arweave.net/${imageTx.id}`;

  // Create metadata JSON
  const metadata = {
    name: `Creatorverse ${tier} Membership`,
    symbol: `CV${tier.substring(0, 3).toUpperCase()}`,
    description: `${tier} tier membership for ${creatorName}`,
    image: imageUrl,
    attributes: [
      { trait_type: "Tier", value: tier },
      { trait_type: "Creator", value: creatorName },
      // ... more attributes
    ],
  };

  // Upload metadata
  const metadataString = JSON.stringify(metadata);
  const metadataTx = await bundlr.upload(metadataString, {
    tags: [{ name: "Content-Type", value: "application/json" }],
  });

  return `https://arweave.net/${metadataTx.id}`;
}
```

## Dynamic NFT Metadata

For membership expiry dates that change, consider:

1. **Off-chain API**: Serve metadata dynamically from your backend
2. **On-chain updates**: Update Metaplex metadata on renewal
3. **Hybrid approach**: Static base metadata + dynamic attributes via API

Example dynamic metadata endpoint:

```typescript
// API endpoint: /api/metadata/:mint
app.get("/api/metadata/:mint", async (req, res) => {
  const membership = await program.account.membership.fetch(membershipPda);

  res.json({
    name: `Creatorverse ${membership.tier} Membership`,
    // ... static metadata
    attributes: [
      { trait_type: "Tier", value: membership.tier },
      {
        trait_type: "Expiry Date",
        display_type: "date",
        value: membership.expiryTime.toNumber()
      },
      {
        trait_type: "Status",
        value: membership.isActive ? "Active" : "Expired"
      },
    ],
  });
});
```

## Marketplace Integration

With Metaplex metadata, your NFTs will automatically be compatible with:

- **Magic Eden**: Primary and secondary sales
- **Tensor**: NFT trading and analytics
- **OpenSea**: Cross-chain NFT marketplace
- **Solanart**: Solana-native marketplace
- **Fractal**: Gaming and utility NFT marketplace

## Best Practices

1. **Use Collections**: Group all membership NFTs per creator
2. **Rich Metadata**: Include high-quality images and detailed attributes
3. **Update on Renewal**: Keep expiry dates current in metadata
4. **Royalty Enforcement**: Set appropriate creator royalties
5. **Verified Creators**: Have creators verify their authorship
6. **Immutable Data**: Store critical data on-chain, not just in metadata
7. **Fallback Images**: Provide default images if custom ones fail to load

## Testing Metadata

Use these tools to validate your metadata:

- **Metaplex Metadata Validator**: https://metaplex-metadata-validator.herokuapp.com/
- **Solana Explorer**: View metadata on devnet/mainnet
- **Magic Eden Testnet**: Test marketplace integration
- **Metaboss CLI**: Bulk metadata operations

## Additional Resources

- Metaplex Documentation: https://docs.metaplex.com/
- Token Metadata Standard: https://docs.metaplex.com/programs/token-metadata/
- Metaplex JS SDK: https://github.com/metaplex-foundation/js
- Arweave Upload Guide: https://docs.bundlr.network/
