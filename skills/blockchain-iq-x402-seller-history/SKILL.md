---
name: blockchain-iq-x402-seller-history
description: Check whether an x402 seller has been steady, not just whether it looks good today. Buys one seller wallet's daily record from the Blockchain IQ Conformance Index for $0.05 USDC on Base and reports its score trend, grade changes, best and worst day and 7-day uptime over up to 90 days. Use when the user asks if an x402 seller or agent service is reliable over time, whether its grade is stable, or how a payTo address has behaved.
tags: [x402, payments, seller-history, conformance, due-diligence, blockchain-iq]
version: 1
visibility: public
metadata:
  clawdbot:
    emoji: "\U0001F4C8"
    homepage: "https://github.com/Selliksss/bankr-blockchain-iq-skills"
    requires:
      bins: [node]
      packages: ["@x402/core@2.34.0", "@x402/evm@2.34.0", "@x402/fetch@2.34.0", "viem@^2.21.0"]
---

# x402 Seller History

When the user asks whether an x402 seller is reliable over time, or whether a grade they saw today
is the one it usually holds, use this skill.

## What it does

1. Buys one seller wallet's **daily record** from the Blockchain IQ Conformance Index: per day its
   score out of 100, grade, rank among mainnet sellers, listed and probed resources, valid-402
   share and seven-day uptime, for up to 90 days. Cost: **$0.05 USDC on Base**, paid per call
   through x402. No account, no API key; the wallet is the credential and settlement is gasless for
   the payer.
2. Turns the record into a read on steadiness: the score trend as a one-line shape, every grade
   change with its date, and whether the handshake is answered the same way twice. See
   `references/history-rules.md`.

## Why history and not just the grade

A seller graded A today and a seller that has held A for a month look identical in a roster. They
are not the same seller. The publisher's own index makes this visible and the publisher's own
payment address shows it plainly: graded A, but with sixteen grade changes in thirty days and a
fifteen-point band. A grade is a reading of one day; a history is whether that day was typical.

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
node scripts/biq-x402.mjs "/api/x402/v1/x402-seller-history?payTo=0x...&days=30" > history.json
node scripts/format-seller-history.mjs < history.json
```

`payTo` is required: an 0x address, or a Solana address. `network` defaults to `eip155:8453` and
`days` to 30, with a maximum of 90.

One line: `node scripts/biq-x402.mjs "/api/x402/v1/x402-seller-history?payTo=0x...&days=30" | node scripts/format-seller-history.mjs`

## Free check first (no wallet, no payment)

```bash
node scripts/biq-x402.mjs --probe "/api/x402/v1/x402-seller-history?payTo=0x..."  # the $0.05 terms
node scripts/biq-x402.mjs --free-sample                                            # a free resource
```

## Rules

- Report the settlement proof with every answer: payer, transaction hash, network, amount. The
  helper prints it in the `settlement` field.
- An unknown wallet answers 404 and a stale roster 503, and the API charges for neither. Say which
  happened rather than retrying: a 404 is a wrong address, not a bad seller.
- Carry the caveat. A steady grade means the handshake was answered the same way every day. It says
  nothing about whether the data is any good, and the publisher makes no safety claim.
- Buy one window per request. The probe runs daily, so a second call the same day buys the same
  document.
- Never ask for, print or store the private key. If it is missing, tell the user to set it.
