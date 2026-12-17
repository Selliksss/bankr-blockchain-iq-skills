#!/usr/bin/env node
/**
 * Pay an x402 seller and report what came back.
 *
 *   node scripts/biq-x402.mjs /api/x402/v1/x402-market > roster.json
 *   node scripts/pay-and-check.mjs --roster roster.json --limit 5 --max-price 0.005
 *
 * The Conformance Index grades a seller by how it answers the handshake. Its probe makes no
 * payment, and the publisher says so plainly. That leaves one question the index cannot answer, and
 * this tool answers it: when you actually pay, does anything come back?
 *
 * This is the whole point of Clearance, reduced to one command. It spends real money, so it says
 * exactly what it will spend before it spends it, and refuses to go over the ceiling it was given.
 *
 * Reads a roster (the JSON the roster resource returns). Writes a report. Spends USDC on Base.
 *
 *   --roster <file>     the roster JSON, required
 *   --limit <n>         how many sellers to test, default 5
 *   --max-price <usd>   the most any single payment may cost, default 0.005
 *   --budget <usd>      the most this run may spend in total, default 0.05
 *   --sort <field>      uptime (default, worst first) or rank
 *   --dry-run           print the plan and the ceiling, spend nothing
 */

import { readFileSync, writeFileSync } from "node:fs";
import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";
import { privateKeyToAccount } from "viem/accounts";

const BASE = "eip155:8453";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const ATOMIC = 1_000_000;

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0) return fallback;
  const next = process.argv[index + 1];
  return next && !next.startsWith("--") ? next : true;
}

const dollars = (atomic) => atomic / ATOMIC;
const atomic = (usd) => Math.round(usd * ATOMIC);

/** The envelope every Blockchain IQ resource returns: the payload sits under `data`. */
function payloadOf(parsed) {
  const inner = parsed?.data;
  if (inner && typeof inner === "object" && inner.data && typeof inner.data === "object") {
    return inner.data;
  }
  return inner ?? parsed;
}

/**
 * The wallet, read from the environment or from a 600-mode file. Never printed, never an argument.
 */
function loadWallet() {
  if (process.env.AGENT_PRIVATE_KEY) return process.env.AGENT_PRIVATE_KEY;
  const file = process.env.KEY_FILE ?? `${process.env.HOME}/.config/biq/wallet.env`;
  try {
    const match = readFileSync(file, "utf8").match(/^\s*EVM_PRIVATE_KEY\s*=\s*(\S+)\s*$/m);
    if (match) return match[1];
  } catch {
    // Fall through to the error below.
  }
  process.stderr.write(
    "no wallet. Set AGENT_PRIVATE_KEY, or write EVM_PRIVATE_KEY=0x... to ~/.config/biq/wallet.env\n",
  );
  process.exit(1);
}

/**
 * What came back, in one word.
 *
 * The distinction that matters is between "the seller answered" and "the seller answered with
 * something". A body that says it failed is a payment that bought nothing, and it is reported as
 * such rather than as a success.
 *
 * Only an explicit failure marker counts. A `message` field does not: `{"message":"pong"}` from a
 * ping endpoint and `{"message":"Hallo Agent"}` from a greeting endpoint are the goods, not errors,
 * and an earlier version of this function reported both as failures. A classifier that calls a
 * working endpoint broken is worse than no classifier, because it manufactures findings.
 */
function classify(status, body) {
  if (status === null) return "no-response";
  if (status < 200 || status >= 300) return `http-${status}`;
  const text = (body ?? "").trim();
  if (text.length === 0) return "empty";
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      // An explicit failure, and only an explicit one.
      if (typeof parsed.error === "string" && parsed.error.length > 0) return "error-body";
      if (parsed.error === true) return "error-body";
      if (parsed.success === false || parsed.ok === false) return "error-body";
      if (Array.isArray(parsed.errors) && parsed.errors.length > 0) return "error-body";
      if (typeof parsed.status === "string" && /^(error|failed|failure)$/i.test(parsed.status)) {
        return "error-body";
      }
    }
  } catch {
    // Not JSON. A non-empty text body still counts as an answer.
  }
  return "delivered";
}

async function main() {
  const rosterPath = arg("roster");
  if (typeof rosterPath !== "string") {
    process.stderr.write("--roster <file> is required. Buy it with: node scripts/biq-x402.mjs /api/x402/v1/x402-market\n");
    process.exit(1);
  }
  const limit = Number(arg("limit", "5"));
  const maxPrice = Number(arg("max-price", "0.005"));
  const budget = Number(arg("budget", "0.05"));
  const sort = String(arg("sort", "uptime"));
  const dryRun = Boolean(arg("dry-run", false));

  const sellers = payloadOf(JSON.parse(readFileSync(rosterPath, "utf8")))?.sellers ?? [];
  if (sellers.length === 0) {
    process.stderr.write("the roster carried no sellers\n");
    process.exit(1);
  }

  // Only sellers whose entry price fits the per-payment ceiling can be tested at all.
  const candidates = sellers
    .filter((s) => typeof s.minPriceUsd === "number" && s.minPriceUsd <= maxPrice && s.sampleResource)
    .sort(sort === "rank"
      ? (a, b) => a.rank - b.rank
      : (a, b) => (a.uptime7d ?? 1) - (b.uptime7d ?? 1))
    .slice(0, limit);

  const planned = candidates.reduce((sum, s) => sum + s.minPriceUsd, 0);
  process.stdout.write(`plan: ${candidates.length} sellers, worst ${sort} first, ceiling $${maxPrice.toFixed(4)} each\n`);
  for (const s of candidates) {
    const name = (s.serviceNames ?? [])[0] ?? (s.hostnames ?? ["?"])[0];
    process.stdout.write(
      `  ${String(s.rank).padStart(4)}  grade ${s.grade}  score ${s.score}  uptime ${(s.uptime7d ?? 0).toFixed(3)}  ` +
        `$${s.minPriceUsd.toFixed(4)}  ${name}\n`,
    );
  }
  process.stdout.write(`planned spend: $${planned.toFixed(4)}, run budget $${budget.toFixed(4)}\n`);

  if (planned > budget) {
    process.stderr.write(`refused [budget] the plan costs $${planned.toFixed(4)}, over the $${budget.toFixed(4)} run budget\n`);
    process.exit(2);
  }
  if (dryRun) {
    process.stdout.write("dry run: nothing was spent.\n");
    return;
  }

  const account = privateKeyToAccount(loadWallet());

  /**
   * The cap is enforced here, by the client's own spend control and by a policy that refuses
   * anything over the run budget. The recipient rule is deliberately NOT applied: this tool pays
   * sellers chosen from the roster, and every one of them is outside the publisher's own catalog.
   * That is the point of the tool, and it is why the roster is the source of the addresses.
   */
  let spentAtomic = 0n;
  const fetchWithPayment = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: BASE, client: new ExactEvmScheme(account) }],
    policies: [
      (_version, requirements) =>
        requirements.filter((requirement) => {
          const amount = BigInt(requirement.amount);
          if (amount > atomic(maxPrice)) {
            process.stderr.write(
              `refused [cap] the server asked for $${dollars(Number(amount)).toFixed(4)}, over the $${maxPrice.toFixed(4)} ceiling\n`,
            );
            return false;
          }
          if (spentAtomic + amount > atomic(budget)) {
            process.stderr.write(
              `refused [budget] paying would put this run at $${dollars(Number(spentAtomic + amount)).toFixed(4)}, over $${budget.toFixed(4)}\n`,
            );
            return false;
          }
          return true;
        }),
    ],
    spendControls: { maxAmountPerPayment: maxPrice },
  });

  const out = arg("out", "pay-and-check.json");
  let spent = 0;
  const results = [];
  for (const seller of candidates) {
    const name = (seller.serviceNames ?? [])[0] ?? (seller.hostnames ?? ["?"])[0];
    const record = {
      rank: seller.rank,
      name,
      payTo: seller.payTo,
      grade: seller.grade,
      score: seller.score,
      uptime7d: seller.uptime7d,
      priceUsd: seller.minPriceUsd,
      url: seller.sampleResource,
      status: null,
      outcome: null,
      bodyBytes: 0,
      bodyHead: "",
      tx: null,
    };

    try {
      const response = await fetchWithPayment(seller.sampleResource, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      const body = await response.text();
      record.status = response.status;
      record.bodyBytes = body.length;
      record.bodyHead = body.slice(0, 300);
      record.outcome = classify(response.status, body);

      // The settlement travels base64 in a header. Reading it back is how the payer learns what
      // actually moved, rather than what the roster said would move.
      let settlement = null;
      for (const header of ["payment-response", "x-payment-response"]) {
        const value = response.headers.get(header);
        if (!value) continue;
        try {
          settlement = JSON.parse(Buffer.from(value, "base64").toString("utf8"));
          break;
        } catch {
          settlement = null;
        }
      }
      if (settlement) {
        record.tx = settlement.transaction ?? null;
        record.settledAmount = settlement.amount ?? null;
      }
      // Money leaves only when the seller's own middleware says the settlement succeeded.
      if (settlement?.success) {
        const moved = Number(BigInt(String(settlement.amount ?? atomic(seller.minPriceUsd))));
        spentAtomic += BigInt(moved);
        record.chargedUsd = dollars(moved);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      record.outcome = /402/.test(message) ? "no-settlement" : "threw";
      record.error = message.slice(0, 200);
    }

    // The roster's quoted entry price is the planning figure, kept separate from what the
    // settlement reported, so the two can be compared.
    spent += seller.minPriceUsd;
    results.push(record);

    process.stdout.write(
      `  ${record.outcome.padEnd(14)} ${String(record.status ?? "-").padStart(4)}  ` +
        `${String(record.bodyBytes).padStart(7)}b  ${name}\n`,
    );

    // The report is written after every seller rather than at the end. A run of sixty payments
    // takes minutes, and a run that is interrupted should still leave what it bought on disk.
    writeFileSync(String(out), JSON.stringify(buildReport(results, account, planned, spent), null, 2));

    if (spent >= budget) {
      process.stderr.write(`stopping: run budget of $${budget.toFixed(4)} reached\n`);
      break;
    }
  }

  const report = buildReport(results, account, planned, spent);
  process.stdout.write(`\nspent $${spent.toFixed(4)} of $${budget.toFixed(4)}\n`);
  process.stdout.write(`report: ${out}\n`);
  process.stdout.write(`outcomes: ${JSON.stringify(report.outcomes)}\n`);
}

/**
 * The report, as a value.
 *
 * Built in one place so the incremental write and the final write cannot drift apart, and so a run
 * that stops early still produces a document with the same shape as one that finished.
 */
function buildReport(results, account, planned, spent) {
  return {
    at: new Date().toISOString(),
    payer: account.address,
    plannedUsd: planned,
    spentUsd: spent,
    tested: results.length,
    outcomes: results.reduce((counts, r) => ({ ...counts, [r.outcome]: (counts[r.outcome] ?? 0) + 1 }), {}),
    results,
    note:
      "The Conformance Index grades the handshake and its probe makes no payment. This report is what " +
      "happened when one was made. A seller's grade is not a claim about the answer, and this is not a " +
      "claim about the seller.",
  };
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
