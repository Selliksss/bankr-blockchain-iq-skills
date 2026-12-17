#!/usr/bin/env node
/**
 * Turn one seller's daily record into a read on whether it is steady.
 *
 *   node scripts/biq-x402.mjs "/api/x402/v1/x402-seller-history?payTo=0x...&days=30" \
 *     | node scripts/format-seller-history.mjs
 *
 * The roster answers what a seller looks like today. This answers whether it looked like that
 * yesterday, and the day before. A grade that flickers between A and B is a different seller from
 * one that has held A for a month, and only the history shows which is which.
 *
 * Reads the history JSON on stdin. Prints a read on stdout. Writes nothing, and calls nothing.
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

/** A one-character trend line over the window, so a month of scores reads at a glance. */
function spark(scores) {
  const marks = "▁▂▃▄▅▆▇█";
  if (scores.length === 0) return "";
  const low = Math.min(...scores);
  const high = Math.max(...scores);
  if (high === low) return marks[4].repeat(scores.length);
  return scores
    .map((s) => marks[Math.min(marks.length - 1, Math.round(((s - low) / (high - low)) * (marks.length - 1)))])
    .join("");
}

function main() {
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(0, "utf8"));
  } catch (error) {
    process.stderr.write(`could not read the history on stdin: ${error.message}\n`);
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

  const history = payloadOf(parsed);
  const days = Array.isArray(history?.days) ? history.days : [];
  const summary = history?.summary ?? {};

  if (days.length === 0) {
    process.stderr.write(
      "the history carried no days. An unknown wallet answers 404 and a stale roster 503, and the\n" +
        "API charges for neither. Check the payTo address before retrying.\n",
    );
    process.exit(1);
  }

  const scores = days.map((d) => d.score).filter((s) => typeof s === "number");
  const latest = summary.latest ?? days[days.length - 1];
  const changes = summary.gradeChanges ?? [];

  const out = [];
  out.push(`x402 seller history, ${history.payTo}`);
  out.push(`  network         ${history.network}${history.isTestnet ? " (testnet)" : ""}`);
  out.push(`  window          ${history.from} to ${history.to}  (${summary.daysReturned ?? days.length} days requested ${history.requestedDays})`);
  out.push(`  first seen      ${history.firstSeenDay ?? "unknown"}`);
  out.push("");
  out.push(`  latest          ${latest.day}  grade ${latest.grade}  score ${latest.score}  rank ${latest.rank}`);
  out.push(`  best            ${summary.bestScore ?? Math.max(...scores)}`);
  out.push(`  worst           ${summary.worstScore ?? Math.min(...scores)}`);
  out.push(`  trend           ${spark(scores)}`);
  out.push("");

  if (changes.length === 0) {
    out.push("  grade changes   none in the window");
  } else {
    out.push(`  grade changes   ${changes.length} in the window:`);
    for (const change of changes) {
      out.push(`                    ${change.day}  ${change.from} -> ${change.to}`);
    }
  }

  const spread = (summary.bestScore ?? Math.max(...scores)) - (summary.worstScore ?? Math.min(...scores));
  out.push("");
  if (changes.length === 0 && spread <= 5) {
    out.push("  read            steady. The same grade every day and a narrow score band, which is");
    out.push("                  what a maintained endpoint looks like from outside.");
  } else if (changes.length <= 2) {
    out.push(`  read            mostly steady, with a ${spread.toFixed(1)} point band. A single grade change`);
    out.push("                  is usually a probe landing while something was being deployed.");
  } else {
    out.push(`  read            uneven. ${changes.length} grade changes and a ${spread.toFixed(1)} point band means the`);
    out.push("                  handshake is not answered the same way twice, which is worth knowing");
    out.push("                  before wiring a spend limit to it.");
  }

  const uptime = days[days.length - 1]?.uptime7d;
  if (typeof uptime === "number" && uptime < 0.95) {
    out.push(`  uptime 7d       ${pct(uptime)}, below 95%. Some of the daily probes did not get a valid 402 back.`);
  }

  out.push("");
  out.push("  what this is    the publisher's own daily unpaid probe, not a payment and not a");
  out.push("                  judgement of the data. A steady grade means the handshake was answered");
  out.push("                  the same way every day; it says nothing about what the data is worth.");
  out.push("  source          https://www.blockchainiq.co/x402/index#methodology");
  out.push("");
  process.stdout.write(`${out.join("\n")}\n`);
}

main();
