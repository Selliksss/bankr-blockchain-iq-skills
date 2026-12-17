#!/usr/bin/env node
/**
 * Turn the x402 seller roster into a decision about one seller, or about the market as a whole.
 *
 *   node scripts/biq-x402.mjs /api/x402/v1/x402-market | node scripts/format-seller-check.mjs
 *   ... | node scripts/format-seller-check.mjs --payTo 0x617da9383fba67e86137bc4924b8b7e400fb7c9e
 *   ... | node scripts/format-seller-check.mjs --grade A --limit 10
 *
 * The roster grades a seller on how its listed endpoints answered the x402 handshake on the probe
 * day. Blockchain IQ states the limit of that plainly and this formatter carries it through: "The
 * grade says how a listed endpoint answered the x402 handshake on the probe day, not how good the
 * seller is." So the verdict here is about the handshake and the activity, and it says so.
 *
 * Reads the roster JSON on stdin. Prints a verdict on stdout. Writes nothing, and calls nothing.
 */

import { readFileSync } from "node:fs";

/** The envelope every Blockchain IQ resource returns: the payload sits under `data`. */
function payloadOf(parsed) {
  const inner = parsed?.data;
  if (inner && typeof inner === "object" && inner.data && typeof inner.data === "object") {
    return inner.data;
  }
  return inner ?? parsed;
}

function pct(value) {
  if (typeof value !== "number") return "unknown";
  return `${(value * 100).toFixed(1)}%`;
}

function money(value) {
  if (typeof value !== "number") return "unknown";
  return `$${value.toFixed(value < 0.01 ? 4 : 2)}`;
}

/** A grade is a letter; this is what it is worth saying about it. */
function gradeNote(grade) {
  if (grade === "A") return "the handshake answered cleanly on the probe day";
  if (grade === "B") return "the handshake answered, with something missing in the terms or the schema";
  if (grade === "C") return "part of what a payer needs was not there on the probe day";
  if (grade === "D") return "little of what a payer needs was there on the probe day";
  if (grade === "F") return "the endpoint did not answer the handshake at all on the probe day";
  return "no grade was published for this seller";
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(0, "utf8"));
  } catch (error) {
    process.stderr.write(`could not read the roster on stdin: ${error.message}\n`);
    process.exit(1);
  }

  /**
   * A refusal travels through the pipe rather than being disguised as empty data. The helper exits
   * 2 with `{ ok: false, refused: { rule, reason } }`, and a formatter that reported "no days"
   * after a refusal would be blaming the data for the rules working.
   */
  if (parsed?.ok === false && parsed?.refused) {
    process.stdout.write(
      `the purchase was refused by the ${parsed.refused.rule} rule: ${parsed.refused.reason}\n`,
    );
    process.exit(2);
  }

  const roster = payloadOf(parsed);
  const sellers = Array.isArray(roster?.sellers) ? roster.sellers : [];
  const summary = roster?.summary ?? {};

  if (sellers.length === 0) {
    process.stderr.write(
      "the roster carried no sellers. A 503 means the index is missing or its probe is more than\n" +
        "48 hours old, and the API does not charge for that answer.\n",
    );
    process.exit(1);
  }

  const out = [];
  out.push("x402 seller roster, Blockchain IQ Conformance Index");
  out.push(`  probe day       ${summary.probeDay ?? roster.asOf ?? "unknown"}`);
  out.push(`  last probe      ${summary.lastProbeAt ?? roster.lastProbeAt ?? "unknown"}`);
  out.push(
    `  probed          ${summary.probed ?? "unknown"} resources across ${summary.sellers ?? "unknown"} sellers`,
  );
  out.push(
    `  answered 402    ${summary.valid402Pct ?? "unknown"}%   spoke x402 v2  ${summary.v2Pct ?? "unknown"}%   carried a schema  ${summary.withSchemaPct ?? "unknown"}%`,
  );

  const wanted = flag("--payTo")?.toLowerCase();
  if (wanted) {
    const seller = sellers.find((s) => String(s.payTo).toLowerCase() === wanted);
    out.push("");
    if (!seller) {
      out.push(`seller ${wanted}`);
      out.push("  not in the top 1,000 by conformance grade on this probe day.");
      out.push("  That is not a verdict on the seller: the roster is a ranking, and a seller outside");
      out.push("  it may still answer perfectly. Read its own history before deciding.");
    } else {
      out.push(`seller ${seller.payTo}`);
      out.push(`  network         ${seller.network}${seller.testnet ? " (testnet)" : ""}`);
      out.push(`  rank            ${seller.rank}`);
      out.push(`  grade           ${seller.grade}  (score ${seller.score}/100)`);
      out.push(`  uptime 7d       ${pct(seller.uptime7d)}`);
      out.push(`  resources       ${seller.resources} across ${seller.hosts} host(s)`);
      out.push(`  names           ${(seller.serviceNames ?? []).join(", ") || "none published"}`);
      out.push(`  hosts           ${(seller.hostnames ?? []).join(", ") || "none published"}`);
      out.push(`  price range     ${money(seller.minPriceUsd)} to ${money(seller.maxPriceUsd)}`);
      out.push(`  last 30 days    ${seller.l30Payers ?? "unknown"} payers, ${seller.l30Calls ?? "unknown"} calls`);
      out.push(`  first seen      ${seller.firstSeenDay ?? "unknown"}`);
      out.push("");
      out.push(`  verdict         ${gradeNote(seller.grade)}`);
      out.push("  what this is    the handshake and the published activity, nothing more. It is not a");
      out.push("                  judgement of the data, the seller, or its safety. A high grade means");
      out.push("                  the endpoint answered a payer's opening move correctly that day.");
      out.push("  what to do      pay the cheapest resource first and read what comes back before");
      out.push("                  trusting a larger one. The first call is the only honest test.");
    }
    out.push("");
    process.stdout.write(`${out.join("\n")}\n`);
    return;
  }

  const grade = flag("--grade");
  const limit = Number(flag("--limit") ?? 10);
  const filtered = grade ? sellers.filter((s) => s.grade === grade) : sellers;

  out.push("");
  out.push(
    `${grade ? `sellers graded ${grade}` : "top sellers by grade"}, first ${Math.min(limit, filtered.length)} of ${filtered.length}:`,
  );
  for (const seller of filtered.slice(0, limit)) {
    const names = (seller.serviceNames ?? []).slice(0, 2).join(", ") || (seller.hostnames ?? [])[0] || "unnamed";
    out.push(
      `  ${String(seller.rank).padStart(5)}  ${seller.grade}  ${String(seller.score).padStart(3)}/100  up ${pct(seller.uptime7d).padStart(6)}  ${names}`,
    );
  }
  out.push("");
  out.push("The grade describes the handshake on the probe day, not the seller. See the reference in");
  out.push("references/seller-check-rules.md for what each part of the score is worth.");
  out.push("");
  process.stdout.write(`${out.join("\n")}\n`);
}

main();
