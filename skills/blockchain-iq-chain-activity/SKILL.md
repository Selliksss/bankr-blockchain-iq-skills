---
name: blockchain-iq-chain-activity
description: Read one blockchain's activity in one call. Buys the Blockchain IQ network dashboard for a named chain for $0.03 USDC on Base and reports the metrics that moved most in seven days, every other metric, and the publisher's own per-metric caveats. Use when the user asks how busy a chain is, whether activity on Bitcoin, Ethereum, Solana or another of 21 chains is rising or falling, or for a network health briefing.
tags: [onchain, network-activity, metrics, x402, blockchain-iq]
version: 1
visibility: public
metadata:
  clawdbot:
    emoji: "\U0001F310"
    homepage: "https://github.com/Selliksss/bankr-blockchain-iq-skills"
    requires:
      bins: [node]
      packages: ["@x402/core@2.34.0", "@x402/evm@2.34.0", "@x402/fetch@2.34.0", "viem@^2.21.0"]
---

# Chain Activity

When the user asks how busy a chain is, how its activity has moved, or for a network briefing, use
this skill.

## What it does

1. Buys one chain's **network dashboard** from Blockchain IQ: the latest weekly value and the
   seven-day change for every metric on it (transactions, active addresses or senders, fees, blocks,
   value moved and more, varying by chain), with the publisher's own reading of each. Cost: **$0.03
   USDC on Base**, paid per call through x402. No account, no API key; the wallet is the credential
   and settlement is gasless for the payer.
2. Ranks the metrics by how far they moved and leads with the movers, then carries the publisher's
   reading of those movers **with its caveats**, because the caveats are the useful part: an address
   count is not a user count, and one week is not a trend. See `references/metric-caveats.md`.

## Setup (once)

- Node 18+ and the packages in the frontmatter must be installed. From the repository root:
  `npm install`.
- Set `AGENT_PRIVATE_KEY` to a dedicated wallet's key holding a little USDC on Base, or write one
  line, `EVM_PRIVATE_KEY=0x...`, to `~/.config/biq/wallet.env` at mode 600. Never a main wallet,
  never committed.
- The helper refuses any single payment above **$0.10** and any day above **$0.50**, and it pays
  only an address the publisher's own catalog lists. A refusal prints the rule that refused it.

## Run it

```bash
node scripts/biq-x402.mjs /api/x402/v1/network/bitcoin-network > snapshot.json
node scripts/format-chain-activity.mjs < snapshot.json

# More movers, and the publisher's read of each:
node scripts/format-chain-activity.mjs --top 6 < snapshot.json
```

The chain is a dashboard slug or a symbol. The catalog lists 21: `bitcoin-network`, `ethereum-network`,
`solana-network`, `xrp-ledger`, `near-network`, `sui-network`, `ton-network`, `tron-network`,
`aptos-network`, `arbitrum-network`, `avalanche-network`, `bnb-network`, `cronos-network`,
`fantom-network`, `injective-network`, `mantle-network`, `optimism-network`, `polygon-network`,
`provenance-network`, `stellar-network`, `tezos-network`. Symbols such as `btc`, `eth`, `sol` and
`xrp` work too.

One line: `node scripts/biq-x402.mjs /api/x402/v1/network/eth | node scripts/format-chain-activity.mjs`

## Free check first (no wallet, no payment)

```bash
node scripts/biq-x402.mjs --probe /api/x402/v1/network/eth   # the $0.03 terms, pays nothing
node scripts/biq-x402.mjs --free-sample                      # a free resource
```

## Rules

- Report the settlement proof with every answer: payer, transaction hash, network, amount. The
  helper prints it in the `settlement` field.
- Attribute the reads. The per-metric reading is Blockchain IQ's analysis, not yours, and it is
  labelled as theirs for that reason.
- Keep the caveats with the numbers. Reporting a 26% rise in transactions without the publisher's
  note that automated traffic swings it is reporting a number that means less than it looks.
- Never present a single week as a trend. The publisher says this about its own data and the skill
  repeats it rather than smoothing over it.
- Never ask for, print or store the private key. If it is missing, tell the user to set it.
