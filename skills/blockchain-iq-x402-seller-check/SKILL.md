---
name: blockchain-iq-x402-seller-check
description: Check an x402 seller before paying it. Buys the Blockchain IQ x402 Conformance Index for $0.02 USDC on Base and reports one seller's grade, 7-day uptime, published prices and 30-day payer and call counts, or lists the day's best-graded sellers. Use when the user asks whether an x402 endpoint, payTo address or agent service is safe or worth paying, which x402 sellers are reliable, or how a seller answers the x402 handshake.
tags: [x402, payments, seller-check, conformance, due-diligence, blockchain-iq]
version: 1
visibility: public
metadata:
  clawdbot:
    emoji: "🔎"
    homepage: "https://github.com/Selliksss/bankr-blockchain-iq-skills"
    requires:
      bins: [node]
      packages: ["@x402/fetch@2.34.0", "@x402/evm@2.34.0", "@x402/core@2.34.0", "viem@^2.21.0"]
---

# x402 Seller Check

When the user asks whether an x402 seller is worth paying, whether an agent service can be
trusted, or which x402 sellers are reliable, use this skill.

## What it does

1. Buys the **x402 seller roster** from Blockchain IQ: the top 1,000 x402 sellers, each a payTo
   wallet on one network, ranked by an A to F conformance grade from Blockchain IQ's own daily
   unpaid probe of the endpoints in public directories. Cost: **$0.02 USDC on Base**, paid per
   call through x402. No account, no API key; the wallet is the credential and settlement is
   gasless for the payer.
2. Turns the roster into a decision about one seller, or a ranked list. See
   `references/seller-check-rules.md` for what each part of the score is worth and, more
   importantly, what the grade does not mean.

## What the grade does and does not say

Blockchain IQ states the limit of its own index, and this skill carries it through rather than
dropping it: **"The grade says how a listed endpoint answered the x402 handshake on the probe day,
not how good the seller is."**

So a high grade means the seller's listed endpoints returned a valid HTTP 402, spoke x402 v2 and
carried payment terms that parsed, on the day of the probe. It does not mean the data is good, the
price is fair, or the seller is honest. A live example: Blockchain IQ's own payment address is
graded A but sits outside the top 1,000, because the roster is a ranking. Absence from it is not a
verdict either.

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
# The day's roster, ranked:
node scripts/biq-x402.mjs /api/x402/v1/x402-market > roster.json

# One seller:
node scripts/format-seller-check.mjs --payTo 0x... < roster.json

# The best-graded sellers:
node scripts/format-seller-check.mjs --grade A --limit 10 < roster.json
```

One line: `node scripts/biq-x402.mjs /api/x402/v1/x402-market | node scripts/format-seller-check.mjs`

## Free check first (no wallet, no payment)

```bash
node scripts/biq-x402.mjs --probe /api/x402/v1/x402-market   # the $0.02 terms, pays nothing
node scripts/biq-x402.mjs --free-sample                      # a free resource, no wallet
```

## Rules

- Report the settlement proof with every answer: payer, transaction hash, network, amount. The
  helper prints it in the `settlement` field.
- Always carry the caveat. A grade is a handshake reading, and saying otherwise would be inventing
  a safety claim the publisher explicitly declines to make.
- Buy at most one roster per request unless the user asks for a refresh. The probe runs daily, so a
  second call the same day buys the same document.
- A 503 means the index is missing or its probe is more than 48 hours old. The API does not charge
  for that answer; say so and stop rather than retrying.
- Never ask for, print or store the private key. If it is missing, tell the user to set it.
