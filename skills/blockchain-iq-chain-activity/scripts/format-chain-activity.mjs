#!/usr/bin/env node
/**
 * Turn one chain's activity snapshot into the few numbers worth saying out loud.
 *
 *   node scripts/biq-x402.mjs /api/x402/v1/network/bitcoin-network \
 *     | node scripts/format-chain-activity.mjs
 *
 *   node scripts/biq-x402.mjs /api/x402/v1/network/eth | node scripts/format-chain-activity.mjs --top 5
 *
 * A snapshot has ten metrics and a paragraph about each. Ten numbers is not a briefing. This ranks
 * them by how far they moved in seven days, prints the movers, and carries the publisher's own
 * reading of the ones that moved, including the caveats it puts on them.
 *
 * Reads the snapshot JSON on stdin. Prints a briefing on stdout. Writes nothing, and calls nothing.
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

/** Big numbers with a suffix, so a difficulty figure does not fill a line. */
function compact(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return String(value);
  const abs = Math.abs(value);
  if (abs >= 1e15) return `${(value / 1e15).toFixed(2)}Q`;
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (abs >= 1) return value.toFixed(2);
  return value.toFixed(4);
}

/** A change, signed, so a flat metric reads as flat rather than as a small positive. */
function change(pctValue) {
  if (typeof pctValue !== "number") return "   n/a";
  if (pctValue === 0) return "  0.0%";
  const sign = pctValue > 0 ? "+" : "-";
  return `${sign}${Math.abs(pctValue).toFixed(1)}%`;
}

function main() {
  const args = process.argv.slice(2);
  const topIndex = args.indexOf("--top");
  const top = topIndex >= 0 ? Number(args[topIndex + 1]) : 4;

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(0, "utf8"));
  } catch (error) {
    process.stderr.write(`could not read the snapshot on stdin: ${error.message}\n`);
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

  const snapshot = payloadOf(parsed);
  const metrics = Array.isArray(snapshot?.metrics) ? snapshot.metrics : [];
  const reads = snapshot?.analystReads ?? {};

  if (metrics.length === 0) {
    process.stderr.write(
      "the snapshot carried no metrics. Check the chain slug: the catalog lists 21, by dashboard\n" +
        "slug such as bitcoin-network, or by symbol such as btc.\n",
    );
    process.exit(1);
  }

  const out = [];
  out.push(`${snapshot.title ?? snapshot.dashboardSlug} (${snapshot.chain ?? "unknown"})`);
  out.push(`  refreshed       ${snapshot.refreshedAt ?? "unknown"}`);
  out.push(`  metrics         ${metrics.length}`);
  out.push("");

  // Rank by how far each metric moved, so the briefing leads with what changed rather than with
  // whatever order the panel happens to be in.
  const ranked = [...metrics]
    .filter((m) => typeof m?.change7dPct === "number")
    .sort((a, b) => Math.abs(b.change7dPct) - Math.abs(a.change7dPct));

  out.push(`  the ${Math.min(top, ranked.length)} that moved most, in seven days:`);
  for (const metric of ranked.slice(0, top)) {
    out.push(
      `    ${change(metric.change7dPct).padStart(7)}  ${compact(metric.latest?.v).padStart(11)}  ${metric.title}`,
    );
  }
  out.push("");

  out.push("  everything else:");
  for (const metric of metrics) {
    if (ranked.slice(0, top).includes(metric)) continue;
    out.push(
      `    ${change(metric.change7dPct).padStart(7)}  ${compact(metric.latest?.v).padStart(11)}  ${metric.title}`,
    );
  }

  const moved = ranked.slice(0, top).filter((m) => reads[m.panelSlug]);
  if (moved.length > 0) {
    out.push("");
    out.push("  the publisher's own reading of the movers, which carries caveats worth keeping:");
    for (const metric of moved) {
      out.push("");
      out.push(`    ${metric.title}`);
      const text = String(reads[metric.panelSlug]);
      for (const line of wrap(text, 74)) out.push(`      ${line}`);
    }
  }

  out.push("");
  out.push("  what this is    one chain's dashboard in one call, with the publisher's per-metric read.");
  out.push("                  The reads are theirs, not ours, and they carry the caveats above: an");
  out.push("                  address count is not a user count, and a single week is not a trend.");
  out.push("  source          https://www.blockchainiq.co");
  out.push("");
  process.stdout.write(`${out.join("\n")}\n`);
}

/** Wrap a paragraph to a width, breaking on spaces. */
function wrap(text, width) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    if (line.length + word.length + 1 > width) {
      if (line) lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

main();
