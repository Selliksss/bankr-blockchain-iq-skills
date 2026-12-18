# bankr-blockchain-iq-skills

Three [Bankr](https://bankr.bot) skills that buy [Blockchain IQ](https://www.blockchainiq.co) data
over x402 on Base, with the three payment rules Blockchain IQ publishes for agents enforced before
anything is signed.

Built for the Blockchain IQ Happy Holidays Build Contest: $100 USDC per slot, three slots (Solana
Agent Kit, Vercel AI SDK, **Bankr skills package, minimum of 3 skills**). Entries close 25 December
2026, 11:59 PM Central. This repository is the **Bankr skills** slot.

## The three skills

| Skill | What it buys | Price | What it answers |
| :--- | :--- | ---: | :--- |
| `blockchain-iq-x402-seller-check` | The x402 seller roster: the Conformance Index's top 1,000 sellers with grades, uptime and 30-day activity | **$0.02** | Is this x402 seller worth paying, and which sellers are answering the handshake cleanly? |
| `blockchain-iq-x402-seller-history` | One seller wallet's daily record, up to 90 days | **$0.05** | Has this seller been steady, or does its grade flicker? |
| `blockchain-iq-chain-activity` | One chain's network dashboard, any of 21 chains | **$0.03** | How busy is this chain, and what moved this week? |

The first two are the reason the package exists. Blockchain IQ runs a daily **unpaid** probe and
grades how each listed endpoint answered the x402 handshake. The day this was written its roster
carried 3,748 sellers, and 50,420 of the index's resources had been probed. Its own published
description of the whole API says it plainly:

> A conformance grade describes how a listed endpoint answered the x402 handshake on the probe day.
> It is not a rating of the seller, its data or its safety.

So the grades are useful and easy to misread in the same breath. These skills carry the caveat with
the number, in the output itself, rather than in a footnote. A seller outside the top 1,000 is not
called bad, because the publisher's own payment address is graded A and sits outside it.

## The rules, and why they are the point

Blockchain IQ publishes guidance for agents that pay it, in its words:

> Before paying, set a per-payment cap of $2.00 or less and a daily budget, and pay only the payTo
> address listed in the agent index.

Three checks. The first two are enforced by the x402 client at the layer it owns. **The third is
not, and it is the one that matters**, because the `payTo` in a 402 response is supplied by whoever
answered the request while the `payTo` in the catalog is supplied by the publisher. A client that
pays the address in the response cannot tell the publisher's address from an attacker's, because
both arrive the same way.

Every skill here carries its own copy of `scripts/biq-x402.mjs`, and that helper enforces all three
before anything is signed:

- **cap** at `$0.10` per payment, `BIQ_MAX_PER_PAYMENT` to change it
- **daily budget** at `$0.50` over a rolling 24 hours, `BIQ_DAILY_BUDGET` to change it
- **recipient** against the publisher's own catalog, read fresh before every payment

A refusal names the rule that refused it and exits `2`. Nothing is signed. The budget records what
settled and never what was attempted, so a refused call costs the budget nothing.

The exit codes are distinct on purpose, so a script can tell the three apart: `2` a rule refused,
`1` a fault, `3` nothing to pay with. A refusal is a value with the rule in it, not an exception,
and a formatter downstream relays it rather than reporting the refusal as empty data.

The terms are read once before the client is asked to pay, on a request that costs nothing, and the
three rules are applied there. The client applies them again as it pays. The check happens twice
because of an ordering detail worth knowing: the x402 client runs its own spend controls *before* it
runs a policy, and a policy that filters an empty list is never called, so by the time the client
throws, the rule that refused is gone and only the client's own sentence remains. Reading the 402
first keeps the refusal named.

Each skill keeps its own copy of the helper on purpose: Bankr installs a skill from its own folder,
and nothing outside that folder comes with it. A test holds the copies identical, so the rules
cannot drift between skills.

## Install

Skills install from their folder in this repository:

```
install the blockchain-iq-x402-seller-check skill from https://github.com/Selliksss/bankr-blockchain-iq-skills/tree/main/skills/blockchain-iq-x402-seller-check
install the blockchain-iq-x402-seller-history skill from https://github.com/Selliksss/bankr-blockchain-iq-skills/tree/main/skills/blockchain-iq-x402-seller-history
install the blockchain-iq-chain-activity skill from https://github.com/Selliksss/bankr-blockchain-iq-skills/tree/main/skills/blockchain-iq-chain-activity
```

Then, from this repository, install the packages the skills declare:

```bash
npm install
```

Each skill's `catalog.json` lists the same install command and its setup steps.

## Run a skill

```bash
# The day's best-graded x402 sellers:
node skills/blockchain-iq-x402-seller-check/scripts/biq-x402.mjs /api/x402/v1/x402-market \
  | node skills/blockchain-iq-x402-seller-check/scripts/format-seller-check.mjs --grade A --limit 5

# One seller, and whether it has been steady:
node skills/blockchain-iq-x402-seller-history/scripts/biq-x402.mjs \
  "/api/x402/v1/x402-seller-history?payTo=0x617da9383fba67e86137bc4924b8b7e400fb7c9e&days=30" \
  | node skills/blockchain-iq-x402-seller-history/scripts/format-seller-history.mjs

# What moved on Bitcoin this week, with the publisher's reading:
node skills/blockchain-iq-chain-activity/scripts/biq-x402.mjs /api/x402/v1/network/bitcoin-network \
  | node skills/blockchain-iq-chain-activity/scripts/format-chain-activity.mjs --top 3
```

Every skill runs in three modes, and two of them cost nothing:

```bash
node scripts/biq-x402.mjs --catalog                        # the free catalog
node scripts/biq-x402.mjs --free-sample                    # a free resource
node scripts/biq-x402.mjs --probe /api/x402/v1/x402-market # the $0.02 terms, pays nothing
```

## The wallet

The key is read from `AGENT_PRIVATE_KEY`, or from `~/.config/biq/wallet.env` at mode 600. It is
never printed, never passed as an argument, and never committed; `.gitignore` excludes `*.env`.

A dedicated wallet holding a little USDC on Base is enough. **Gas is not needed**: the exact scheme
settles with an EIP-3009 authorisation that the facilitator submits, so the payer sends no
transaction and pays no gas.

## Tests

```bash
npm test              # 29 tests, no network, no key, no spend
BIQ_LIVE=1 npm test   # 34 tests, reads the live catalog and sends unpaid requests
```

The 29 offline tests hold two things:

- **The Bankr format.** Bankr's docs say "a folder without a valid `catalog.json`, or whose
  `SKILL.md` has no description, is skipped and won't appear in the Bankr catalog", so every skill
  is checked against the spec: the folder layout, the frontmatter, the `catalog.json` fields, that
  its `slug` equals the folder name, that the logo it names exists, that every reference the
  `SKILL.md` points at exists, and the 1 MB and 100 KB size caps.
- **The formatters.** Each is fed the shape the live resource returns and checked for the reading
  it should print, including the caveat, and for exiting `1` with a reason rather than printing
  nonsense.

Two more hold that the helper copies are byte-identical across skills, and that no secret material
is committed anywhere in the tree.

The five live tests exercise the refusal path against the real API, and they spend nothing because
every case is refused before anything is signed. There is one per rule, including the recipient
rule, which is the one the x402 client does not provide. Each asserts that the refusal names its
rule and that the client was never called. A test that only checked the exit code would pass while
the rule was being lost, which is the bug these were written after.

## A paid call, verified on the chain

The helper was run against the live API with a real wallet on 17 December 2026. The settlement is
[block 71799882](https://basescan.org/tx/0xed3d06a5e1966dcd050f31ddbab228c775735c0cdc19c13767b4580b0df4e9d3):
one transfer of 0.01 USDC to `0x617dA9383fbA67e86137BC4924b8b7E400fB7C9e`, which is the address the
publisher's own catalog lists. HTTP 200, and the data came back.

The wallet paid no gas. The exact scheme settles with an EIP-3009 authorisation that the facilitator
submits, so the payer signs and never sends a transaction.

## What this does not claim

- It does not claim the conformance grade measures safety. The publisher explicitly declines to
  make that claim, and these skills repeat the disclaimer instead of dropping it.
- It does not claim to be the first integration with this API. Several exist, listed on Blockchain
  IQ's own integrations page.
- It does not claim the seller check is a substitute for reading what you bought. The last honest
  test is paying the cheapest resource and reading the answer, and the skills say so in their own
  output.
- It does not claim the metrics mean what their names suggest. Several do not, and the publisher
  says which, so the skills carry those readings verbatim.

## Layout

```
scripts/biq-x402.mjs                     the shared helper, one copy per skill
skills/<slug>/SKILL.md                   the frontmatter and the instructions the agent reads
skills/<slug>/catalog.json               how the skill is listed and installed
skills/<slug>/logo.svg                   the square brand mark
skills/<slug>/references/                companion docs, fetched on demand
skills/<slug>/scripts/biq-x402.mjs       the helper, so the skill installs on its own
skills/<slug>/scripts/format-*.mjs       the reading each skill produces
test/                                    the format and the formatters, no network
```

## Licence and attribution

MIT. Data and analysis are Blockchain IQ's; the index is built from x402-list.com (CC BY 4.0) and
the grades are computed by Blockchain IQ. Nothing here is investment advice, and the API's own
disclaimer is carried through every formatter.
