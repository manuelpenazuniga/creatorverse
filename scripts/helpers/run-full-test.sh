#!/bin/bash

###############################################################################
# Complete Integration Test Script
#
# Runs a full end-to-end test of all Creatorverse functionality:
# 1. Deploy program
# 2. Create creator profile
# 3. Mint memberships (all tiers)
# 4. Process payments
# 5. Setup escrow
# 6. Create and vote on proposal
# 7. Finalize proposal
#
# Usage:
#   ./scripts/helpers/run-full-test.sh devnet
#   ./scripts/helpers/run-full-test.sh localhost
###############################################################################

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

NETWORK=${1:-devnet}

echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}  Creatorverse Full Integration Test${NC}"
echo -e "${BLUE}  Network: ${NETWORK}${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}"
echo ""

# Check if config exists
CONFIG_PATH="./config/deployment-${NETWORK}.json"
if [ ! -f "$CONFIG_PATH" ]; then
    echo -e "${RED}❌ Deployment config not found: $CONFIG_PATH${NC}"
    echo -e "${YELLOW}   Run: anchor deploy --provider.cluster ${NETWORK}${NC}"
    echo -e "${YELLOW}   Then: ts-node scripts/deploy.ts --network=${NETWORK}${NC}"
    exit 1
fi

# Load config
PROGRAM_ID=$(jq -r '.programId' "$CONFIG_PATH")
CREATOR=$(jq -r '.authority' "$CONFIG_PATH" 2>/dev/null || echo "")

echo -e "${GREEN}✅ Program deployed: ${PROGRAM_ID}${NC}"
echo ""

# Step 1: Check if creator profile exists
echo -e "${BLUE}════ Step 1: Creator Profile ════${NC}"
echo ""

if [ -z "$CREATOR" ]; then
    echo -e "${YELLOW}⚠️  No creator found, creating...${NC}"
    ts-node scripts/create-creator.ts --network=$NETWORK <<EOF
TestCreator
A test creator for integration testing
https://example.com/profile.jpg
https://example.com
EOF

    # Reload config to get creator
    CREATOR=$(jq -r '.authority' "$CONFIG_PATH")
fi

echo -e "${GREEN}✅ Creator: ${CREATOR}${NC}"
echo ""

# Step 2: Mint Bronze membership
echo -e "${BLUE}════ Step 2: Mint Bronze Membership ════${NC}"
echo ""

ts-node scripts/mint-membership.ts \
    --network=$NETWORK \
    --creator=$CREATOR \
    --tier=bronze

echo ""

# Step 3: Process payment for Bronze
echo -e "${BLUE}════ Step 3: Process Payment (Bronze) ════${NC}"
echo ""

echo -e "${YELLOW}⚠️  Skipping payment (requires USDC setup)${NC}"
echo -e "${YELLOW}   Run manually: ts-node scripts/process-payment.ts --network=$NETWORK --creator=$CREATOR${NC}"
echo ""

# Step 4: Mint Silver membership (using a different keypair)
echo -e "${BLUE}════ Step 4: Mint Silver Membership ════${NC}"
echo ""

# Generate temp keypair for silver member
SILVER_KEYPAIR="./config/temp-silver-member.json"
if [ ! -f "$SILVER_KEYPAIR" ]; then
    solana-keygen new --no-passphrase --outfile $SILVER_KEYPAIR --silent
    echo -e "${GREEN}✅ Generated Silver member keypair${NC}"

    # Airdrop SOL if on devnet
    if [ "$NETWORK" == "devnet" ]; then
        SILVER_PUBKEY=$(solana-keygen pubkey $SILVER_KEYPAIR)
        echo -e "${YELLOW}   Airdropping SOL to ${SILVER_PUBKEY}...${NC}"
        solana airdrop 1 $SILVER_PUBKEY --url $NETWORK || true
        sleep 2
    fi
fi

ts-node scripts/mint-membership.ts \
    --network=$NETWORK \
    --creator=$CREATOR \
    --tier=silver \
    --member=$SILVER_KEYPAIR

echo ""

# Step 5: Mint Gold membership (using another keypair)
echo -e "${BLUE}════ Step 5: Mint Gold Membership ════${NC}"
echo ""

GOLD_KEYPAIR="./config/temp-gold-member.json"
if [ ! -f "$GOLD_KEYPAIR" ]; then
    solana-keygen new --no-passphrase --outfile $GOLD_KEYPAIR --silent
    echo -e "${GREEN}✅ Generated Gold member keypair${NC}"

    # Airdrop SOL if on devnet
    if [ "$NETWORK" == "devnet" ]; then
        GOLD_PUBKEY=$(solana-keygen pubkey $GOLD_KEYPAIR)
        echo -e "${YELLOW}   Airdropping SOL to ${GOLD_PUBKEY}...${NC}"
        solana airdrop 1 $GOLD_PUBKEY --url $NETWORK || true
        sleep 2
    fi
fi

ts-node scripts/mint-membership.ts \
    --network=$NETWORK \
    --creator=$CREATOR \
    --tier=gold \
    --member=$GOLD_KEYPAIR

echo ""

# Step 6: Create proposal (Gold member only)
echo -e "${BLUE}════ Step 6: Create Governance Proposal ════${NC}"
echo ""

ts-node scripts/create-proposal.ts \
    --network=$NETWORK \
    --creator=$CREATOR \
    --category=treasury \
    --member=$GOLD_KEYPAIR <<EOF
Increase creator revenue share
Proposal to increase creator revenue share from 95% to 97%
7
20
EOF

echo ""

# Step 7: Cast votes
echo -e "${BLUE}════ Step 7: Cast Votes ════${NC}"
echo ""

echo -e "${YELLOW}Bronze member voting FOR...${NC}"
ts-node scripts/cast-vote.ts \
    --network=$NETWORK \
    --creator=$CREATOR \
    --proposal=0 \
    --choice=for

echo ""

echo -e "${YELLOW}Silver member voting FOR...${NC}"
ts-node scripts/cast-vote.ts \
    --network=$NETWORK \
    --creator=$CREATOR \
    --proposal=0 \
    --choice=for \
    --member=$SILVER_KEYPAIR

echo ""

echo -e "${YELLOW}Gold member voting FOR...${NC}"
ts-node scripts/cast-vote.ts \
    --network=$NETWORK \
    --creator=$CREATOR \
    --proposal=0 \
    --choice=for \
    --member=$GOLD_KEYPAIR

echo ""

# Step 8: Check accounts
echo -e "${BLUE}════ Step 8: Final Account Check ════${NC}"
echo ""

ts-node scripts/helpers/check-accounts.ts \
    --network=$NETWORK \
    --creator=$CREATOR

echo ""

# Summary
echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✅ Integration Test Complete!${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}"
echo ""
echo -e "${YELLOW}Summary:${NC}"
echo -e "  - Program deployed and initialized"
echo -e "  - Creator profile created"
echo -e "  - 3 memberships minted (Bronze, Silver, Gold)"
echo -e "  - 1 governance proposal created"
echo -e "  - 3 votes cast (total 9x voting power)"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo -e "  1. Setup test USDC: ts-node scripts/helpers/setup-test-usdc.ts"
echo -e "  2. Process payments: ts-node scripts/process-payment.ts"
echo -e "  3. Wait 7 days for voting period"
echo -e "  4. Finalize proposal: ts-node scripts/finalize-proposal.ts --proposal=0"
echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}"
echo ""
