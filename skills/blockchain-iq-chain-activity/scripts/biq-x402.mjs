#!/usr/bin/env node
/**
 * Buy one Blockchain IQ resource over x402 on Base, with the three payment rules Blockchain IQ
 * publishes for agents enforced before anything is signed.
 *
 *   node scripts/biq-x402.mjs <path>              # buy it
 *   node scripts/biq-x402.mjs --probe <path>      # show the terms, pay nothing
 *   node scripts/biq-x402.mjs --free-sample       # a free resource, no wallet needed
 *   node scripts/biq-x402.mjs --catalog           # the free catalog, no wallet needed
 *
 * Their agent guidance, in their words: "Before paying, set a per-payment cap of $2.00 or less and
 * a daily budget, and pay only the payTo address listed in the agent index." The first two are
 * enforced by the x402 client at the layer it owns; the third is not, and it is the one that
 * matters, because the payTo in a 402 response is supplied by whoever answered the request while
 * the payTo in the catalog is supplied by the publisher. This script checks all three, and refuses
 * rather than paying when one of them fails.
 *
 * Output is JSON on stdout. Progress and refusals go to stderr, so a caller can pipe stdout
 * straight into a formatter.
 *
 * Exit codes: 0 bought, 2 refused by a rule, 3 nothing to pay with, 1 anything else.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";

const CATALOG_URL = process.env.BIQ_CATALOG_URL ?? "https://www.blockchainiq.co/api/x402/v1";
const BASE_URL = "https://www.blockchainiq.co";
const BASE = "eip155:8453";
const USDC_DECIMALS = 6;

/** The per-payment cap and the daily budget, both overridable, both well under their $2.00. */
const MAX_PER_PAYMENT = process.env.BIQ_MAX_PER_PAYMENT ?? "$0.10";
const DAILY_BUDGET = process.env.BIQ_DAILY_BUDGET ?? "$0.50";
const LEDGER = process.env.BIQ_LEDGER ?? join(homedir(), ".cache", "biq-skills", "spend.json");

/** Turn "$0.10" into 100000n. */
function dollarsToAtomic(dollars) {
  const cleaned = String(dollars).replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) throw new Error(`not a dollar amount: ${dollars}`);
  const [whole, fraction = ""] = cleaned.split(".");
  const padded = (fraction + "0".repeat(USDC_DECIMALS)).slice(0, USDC_DECIMALS);
  return BigInt(whole) * 10n ** BigInt(USDC_DECIMALS) + BigInt(padded || "0");
}

/** Turn 100000n into "$0.100000". */
function atomicToDollars(amount) {
  const value = BigInt(amount);
  const whole = value / 10n ** BigInt(USDC_DECIMALS);
  const fraction = (value % 10n ** BigInt(USDC_DECIMALS)).toString().padStart(USDC_DECIMALS, "0");
  return `$${whole}.${fraction}`;
}

/**
 * Read an amount out of a server's payment terms.
 *
 * The amount arrives from whoever answered the request, so it is input rather than a number. A
 * value that is not a run of digits would make `BigInt` throw and turn a refusal into a crash; a
 * negative one is worse, because every negative is below every cap.
 */
function readAmount(amount) {
  if (typeof amount !== "string") return null;
  const trimmed = amount.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  try {
    return BigInt(trimmed);
  } catch {
    return null;
  }
}

/** The publisher's own list of accepted payTo addresses, read from the free catalog. */
async function readIndex() {
  const response = await fetch(CATALOG_URL, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`reading the catalog returned HTTP ${response.status}`);
  const catalog = await response.json();
  const addresses = new Set();
  const networks = new Set();
  for (const rail of catalog.paymentRails ?? []) {
    if (typeof rail?.payTo === "string" && rail.payTo.trim()) addresses.add(rail.payTo.toLowerCase());
    if (typeof rail?.network === "string" && rail.network.trim()) networks.add(rail.network);
  }
  if (addresses.size === 0) throw new Error("the catalog lists no payment addresses");
  return { addresses, networks, source: CATALOG_URL };
}

/**
 * What has been spent today, and recording a spend.
 *
 * A rolling 24 hour window kept in a small file, because each run of a skill is its own process and
 * a budget that resets on every invocation is not a budget. Spend is recorded after settlement and
 * never when a purchase is refused.
 */
function readLedger() {
  try {
    const held = JSON.parse(readFileSync(LEDGER, "utf8"));
    if (typeof held?.windowStart === "number" && typeof held?.spentAtomic === "string") {
      if (Date.now() - held.windowStart < 24 * 60 * 60 * 1000) return held;
    }
  } catch {
    // No ledger, or one this cannot read: the window starts now.
  }
  return { windowStart: Date.now(), spentAtomic: "0" };
}

function recordSpend(amount) {
  const ledger = readLedger();
  ledger.spentAtomic = String(BigInt(ledger.spentAtomic) + BigInt(amount));
  try {
    mkdirSync(dirname(LEDGER), { recursive: true });
    writeFileSync(LEDGER, JSON.stringify(ledger));
  } catch {
    // A ledger that cannot be written costs the budget its memory, not the purchase its result.
  }
}

/** The key, from the environment, or from a file at mode 600. Never printed. */
function loadSigningKey() {
  const fromEnv = process.env.AGENT_PRIVATE_KEY?.trim() ?? process.env.EVM_PRIVATE_KEY?.trim();
  if (fromEnv) return fromEnv;
  const file = join(homedir(), ".config", "biq", "wallet.env");
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const match = line.match(/^\s*(?:EVM_)?PRIVATE_KEY\s*=\s*["']?(0x[0-9a-fA-F]{64})/);
      if (match) return match[1];
    }
  }
  return null;
}

/** Ask for the terms without paying, by sending a plain GET and reading the 402. */
async function probe(path) {
  const response = await fetch(`${BASE_URL}${path}`, { headers: { accept: "application/json" } });
  const header = response.headers.get("payment-required") ?? response.headers.get("x-payment");
  let terms = null;
  if (header) {
    try {
      terms = JSON.parse(Buffer.from(header, "base64").toString("utf8"));
    } catch {
      terms = null;
    }
  }
  return { status: response.status, terms };
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("--catalog")) {
    const response = await fetch(CATALOG_URL, { headers: { accept: "application/json" } });
    const body = await response.json();
    const resources = (body.data ?? []).map((r) => ({
      id: r.id,
      path: r.path,
      price: r.price,
      title: r.title,
    }));
    process.stdout.write(`${JSON.stringify({ ok: true, resource: CATALOG_URL, status: response.status, data: { resources } }, null, 2)}\n`);
    return;
  }

  if (args.includes("--free-sample")) {
    const response = await fetch(`${CATALOG_URL}/sample`, { headers: { accept: "application/json" } });
    const text = await response.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      // A non-JSON body is still a body.
    }
    process.stdout.write(`${JSON.stringify({ ok: response.ok, resource: "/api/x402/v1/sample", status: response.status, data, paid: "free" }, null, 2)}\n`);
    if (!response.ok) process.exitCode = 1;
    return;
  }

  const probing = args.includes("--probe");
  const path = args.find((a) => a.startsWith("/api/"));
  if (!path) {
    process.stderr.write(
      "usage: node scripts/biq-x402.mjs <path> [--probe] [--json]\n" +
        "       node scripts/biq-x402.mjs --free-sample | --catalog\n",
    );
    process.exit(1);
  }

  if (probing) {
    const { status, terms } = await probe(path);
    process.stdout.write(`${JSON.stringify({ ok: status === 402, resource: path, status, terms, paid: "nothing" }, null, 2)}\n`);
    return;
  }

  const key = loadSigningKey();
  if (!key) {
    process.stderr.write(
      "no signing key. Set AGENT_PRIVATE_KEY to a dedicated wallet holding a little USDC on Base,\n" +
        "or write one line, EVM_PRIVATE_KEY=0x..., to ~/.config/biq/wallet.env with mode 600.\n",
    );
    process.exit(3);
  }

  const index = await readIndex();
  const { wrapFetchWithPaymentFromConfig } = await import("@x402/fetch");
  const { ExactEvmScheme } = await import("@x402/evm");
  const { privateKeyToAccount } = await import("viem/accounts");

  const cap = dollarsToAtomic(MAX_PER_PAYMENT);
  const budget = dollarsToAtomic(DAILY_BUDGET);
  const ledger = readLedger();
  const spent = BigInt(ledger.spentAtomic);

  /**
   * Refusals raised during this run.
   *
   * The rules run while the client is choosing what to pay, and a refusal is a filter rather than
   * an exception. But when every option is filtered out the client has nothing left to sign and
   * throws, so the rule that refused is only available from this list by then. Reporting the
   * client's own sentence without it would lose the one thing worth knowing.
   */
  const refusals = [];
  const refuse = (rule, reason) => {
    // One entry per distinct refusal. A rule is asked about every rail the server offers, so the
    // same sentence would otherwise be logged once per rail and the log would read as noise.
    if (!refusals.some((seen) => seen.rule === rule && seen.reason === reason)) {
      refusals.push({ rule, reason });
      process.stderr.write(`refused [${rule}] ${reason}\n`);
    }
    return false;
  };

  /** The three rules, in the order Blockchain IQ states them, as the client's own policy hook. */
  const policies = [
    (_version, requirements) =>
      requirements.filter((requirement) => {
        const amount = readAmount(requirement.amount);
        if (amount === null) {
          return refuse(
            "cap",
            `the server asked for an amount that is not a whole number of atomic units: ${JSON.stringify(requirement.amount)}`,
          );
        }
        if (amount > cap) {
          return refuse(
            "cap",
            `the server asked for ${atomicToDollars(amount)}, over the ${atomicToDollars(cap)} per-payment cap`,
          );
        }
        if (spent + amount > budget) {
          return refuse(
            "budget",
            `paying ${atomicToDollars(amount)} would put today at ${atomicToDollars(spent + amount)}, over the ${atomicToDollars(budget)} budget`,
          );
        }
        return true;
      }),
    (_version, requirements) =>
      requirements.filter((requirement) => {
        const listed =
          index.addresses.has(String(requirement.payTo).toLowerCase()) &&
          index.networks.has(requirement.network);
        if (!listed) {
          return refuse(
            "recipient",
            `the server asked for ${requirement.payTo} on ${requirement.network}, which is not in the index published at ${index.source}`,
          );
        }
        return true;
      }),
  ];

  /**
   * Check the terms before anything is signed.
   *
   * The client applies the same rules, but it runs its own spend controls before it runs a policy,
   * and those controls can empty the list of requirements without a policy ever seeing one. A
   * filter over an empty array never calls its callback, so the rule that refused is lost and the
   * only thing left is the client's own sentence. Reading the 402 here, on a request that pays
   * nothing, keeps the refusal ours and named, and means the client is only ever asked to pay for
   * terms that already passed.
   */
  const offered = await probe(path);
  if (offered.status === 402 && (offered.terms?.accepts?.length ?? 0) > 0) {
    const version = offered.terms?.x402Version ?? 2;
    let surviving = offered.terms.accepts;
    for (const policy of policies) surviving = policy(version, surviving);
    if (surviving.length === 0) {
      const refused = refusals[refusals.length - 1] ?? {
        rule: "none",
        reason: "every payment option in the terms was filtered out",
      };
      process.stderr.write(`refused before anything was signed: ${refused.reason}\n`);
      process.stdout.write(
        `${JSON.stringify({ ok: false, refused: { ...refused, rules: refusals }, clientSaid: null }, null, 2)}\n`,
      );
      process.exit(2);
    }
  }

  const account = privateKeyToAccount(key);
  const fetchWithPayment = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: BASE, client: new ExactEvmScheme(account) }],
    policies,
    spendControls: { maxAmountPerPayment: MAX_PER_PAYMENT },
  });

  let response;
  try {
    response = await fetchWithPayment(`${BASE_URL}${path}`, { method: "GET" });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`refused before anything was signed: ${message}\n`);
    // The last rule to refuse is the one that left nothing to sign. When none did, the client
    // stopped for a reason of its own and that sentence is the honest answer.
    const refused = refusals[refusals.length - 1] ?? { rule: "none", reason: message };
    process.stdout.write(
      `${JSON.stringify({ ok: false, refused: { ...refused, rules: refusals }, clientSaid: message }, null, 2)}\n`,
    );
    process.exit(2);
  }

  let settlement = null;
  for (const name of ["payment-response", "x-payment-response"]) {
    const value = response.headers.get(name);
    if (!value) continue;
    try {
      settlement = JSON.parse(Buffer.from(value, "base64").toString("utf8"));
      break;
    } catch {
      settlement = null;
    }
  }

  const text = await response.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    // A non-JSON body is still a body.
  }

  if (response.ok && settlement?.success) {
    const paid = readAmount(String(settlement.amount ?? "")) ?? cap;
    recordSpend(paid);
  }

  const result = {
    ok: response.ok,
    resource: path,
    status: response.status,
    payer: account.address,
    paid: response.ok ? undefined : "nothing",
    settlement,
    data,
  };

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

  if (!response.ok) process.exitCode = 1;
}

await main();
