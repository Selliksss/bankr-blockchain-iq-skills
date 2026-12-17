/**
 * The formatters, on fixtures.
 *
 * Each one reads a Blockchain IQ payload on stdin and prints a reading. The fixtures here are the
 * shapes the live resources actually return, cut down to a few rows, so these tests touch no
 * network, sign nothing and spend nothing. The live shapes were read on 2026-12-17.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Run a formatter with a payload on stdin and return stdout, or the exit code and stderr. */
function run(script, payload, args = []) {
  try {
    const stdout = execFileSync("node", [join(ROOT, script), ...args], {
      input: typeof payload === "string" ? payload : JSON.stringify(payload),
      encoding: "utf8",
    });
    return { code: 0, stdout };
  } catch (error) {
    return { code: error.status ?? 1, stdout: error.stdout ?? "", stderr: error.stderr ?? "" };
  }
}

/** Every Blockchain IQ resource wraps its payload: { source, disclaimer, terms, count, data }. */
const envelope = (data, count) => ({
  source: "Blockchain IQ",
  disclaimer: "Market data and analysis, not investment advice.",
  terms: "https://www.blockchainiq.co/terms",
  count,
  data,
});

const ROSTER = envelope(
  {
    asOf: "2026-12-17",
    lastProbeAt: "2026-12-17T02:37:08.753Z",
    summary: {
      probeDay: "2026-12-17",
      lastProbeAt: "2026-12-17T02:37:08.753Z",
      sellers: 3748,
      testnetSellers: 54,
      resources: 74391,
      probed: 50420,
      valid402Pct: 79.2,
      v2Pct: 78.2,
      withSchemaPct: 78.4,
      warningCount: 0,
    },
    sellers: [
      {
        rank: 1,
        testnet: false,
        payTo: "0x7284d41b5b852f2bd4c99bdf95043d84452d299c",
        network: "eip155:8453",
        asset: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
        scheme: "exact",
        grade: "A",
        score: 100,
        resources: 2,
        hosts: 2,
        hostnames: ["ax1-new.vercel.app", "console.ax1.vc"],
        serviceNames: ["AX1 Console"],
        uptime7d: 0.9286,
        firstSeenDay: "2026-10-20",
        lastSeenAt: "2026-12-17T02:37:08.753Z",
        minPriceUsd: 0.01,
        maxPriceUsd: 0.25,
        l30Payers: 12,
        l30Calls: 340,
        sampleResource: "https://ax1-new.vercel.app/api/x402/echo",
      },
      {
        rank: 2,
        testnet: false,
        payTo: "0x8b29dabd6fbb5a09dacbc7978eaed66a8540721d",
        network: "eip155:8453",
        grade: "B",
        score: 78,
        resources: 2,
        hosts: 1,
        hostnames: ["x402.clashofcoins.com"],
        serviceNames: ["Clash of Coins"],
        uptime7d: 0.9,
        minPriceUsd: 0.02,
        maxPriceUsd: 0.02,
        l30Payers: 3,
        l30Calls: 9,
      },
    ],
  },
  2,
);

const HISTORY = envelope(
  {
    payTo: "0x617da9383fba67e86137bc4924b8b7e400fb7c9e",
    network: "eip155:8453",
    isTestnet: false,
    requestedDays: 4,
    from: "2026-12-14",
    to: "2026-12-17",
    firstSeenDay: "2026-10-20",
    days: [
      { day: "2026-12-14", rank: 900, grade: "A", score: 96.0, resources: 26, probed: 26, valid402Share: 0.96, uptime7d: 0.97, v2: 25, hosts: 1 },
      { day: "2026-12-15", rank: 1100, grade: "B", score: 88.0, resources: 26, probed: 26, valid402Share: 0.88, uptime7d: 0.95, v2: 25, hosts: 1 },
      { day: "2026-12-16", rank: 1000, grade: "A", score: 95.0, resources: 26, probed: 26, valid402Share: 0.95, uptime7d: 0.94, v2: 25, hosts: 1 },
      { day: "2026-12-17", rank: 1804, grade: "A", score: 95.35, resources: 26, probed: 26, valid402Share: 0.95, uptime7d: 0.913, v2: 25, hosts: 1 },
    ],
    summary: {
      daysReturned: 4,
      latest: { day: "2026-12-17", rank: 1804, grade: "A", score: 95.35 },
      bestScore: 96.0,
      worstScore: 88.0,
      gradeChanges: [
        { day: "2026-12-15", from: "A", to: "B" },
        { day: "2026-12-16", from: "B", to: "A" },
      ],
    },
  },
  4,
);

const NETWORK = envelope(
  {
    dashboardSlug: "bitcoin-network",
    title: "Bitcoin Network",
    chain: "btc",
    refreshedAt: "2026-12-17T00:05:51.842+00:00",
    metrics: [
      { panelSlug: "weekly-transactions", title: "Transactions per week", unit: "count", latest: { t: "2026-12-15", v: 4232750 }, prior: { t: "2026-12-08", v: 3345754 }, change7dPct: 26.51 },
      { panelSlug: "fee-per-transaction", title: "Average fee per transaction", unit: "count", latest: { t: "2026-12-15", v: 507.2113 }, prior: { t: "2026-12-08", v: 1164.0 }, change7dPct: -56.45 },
      { panelSlug: "difficulty", title: "Mining difficulty", unit: "count", latest: { t: "2026-12-15", v: 145088938867954.3 }, prior: { t: "2026-12-08", v: 145088938867954.3 }, change7dPct: 0 },
    ],
    rankings: [],
    analystReads: {
      "weekly-transactions": "How heavily the network is used. Automated and data-embedding traffic can swing it as much as payments do, so read it next to the fee charts rather than as a count of users.",
      "fee-per-transaction": "Fees divided by transactions, in satoshis. A blunt measure: it mixes tiny and very large transactions.",
    },
  },
  3,
);

const CHECK = "skills/blockchain-iq-x402-seller-check/scripts/format-seller-check.mjs";
const HIST = "skills/blockchain-iq-x402-seller-history/scripts/format-seller-history.mjs";
const NET = "skills/blockchain-iq-chain-activity/scripts/format-chain-activity.mjs";

test("the roster formatter reads the summary and ranks the top sellers", () => {
  const { code, stdout } = run(CHECK, ROSTER, ["--limit", "2"]);
  assert.equal(code, 0);
  assert.match(stdout, /probe day\s+2026-12-17/);
  assert.match(stdout, /79\.2%/);
  assert.match(stdout, /AX1 Console/);
  assert.match(stdout, /Clash of Coins/);
  assert.match(stdout, /not the seller/, "the caveat must travel with the numbers");
});

test("the roster formatter names a seller and says what the grade is worth", () => {
  const { code, stdout } = run(CHECK, ROSTER, ["--payTo", "0x7284d41b5b852f2bd4c99bdf95043d84452d299c"]);
  assert.equal(code, 0);
  assert.match(stdout, /grade\s+A\s+\(score 100\/100\)/);
  assert.match(stdout, /uptime 7d\s+92\.9%/);
  assert.match(stdout, /last 30 days\s+12 payers, 340 calls/);
  assert.match(stdout, /not a\s+judgement of the data, the seller, or its safety/);
});

test("the roster formatter refuses to call an unlisted seller bad", () => {
  const { code, stdout } = run(CHECK, ROSTER, ["--payTo", "0xdead00000000000000000000000000000000beef"]);
  assert.equal(code, 0);
  assert.match(stdout, /not in the top 1,000/);
  assert.match(stdout, /Absence is not a verdict|That is not a verdict on the seller/);
});

test("the roster formatter exits non-zero on an empty roster, with a reason", () => {
  const { code, stderr } = run(CHECK, envelope({ sellers: [] }, 0));
  assert.equal(code, 1);
  assert.match(stderr, /48 hours/);
});

test("the history formatter reports the trend, the changes and a steadiness read", () => {
  const { code, stdout } = run(HIST, HISTORY);
  assert.equal(code, 0);
  assert.match(stdout, /latest\s+2026-12-17\s+grade A\s+score 95\.35\s+rank 1804/);
  assert.match(stdout, /best\s+96/);
  assert.match(stdout, /worst\s+88/);
  assert.match(stdout, /trend\s+[▁▂▃▄▅▆▇█]{4}/);
  assert.match(stdout, /2026-12-15\s+A -> B/);
  assert.match(stdout, /uneven|mostly steady|steady/);
  assert.match(stdout, /91\.3%, below 95%/);
});

test("the history formatter exits non-zero when there are no days, and says which answer that was", () => {
  const { code, stderr } = run(HIST, envelope({ payTo: "0x0", days: [] }, 0));
  assert.equal(code, 1);
  assert.match(stderr, /404/);
  assert.match(stderr, /503/);
});

test("the chain formatter leads with the movers and carries the publisher's reading", () => {
  const { code, stdout } = run(NET, NETWORK, ["--top", "2"]);
  assert.equal(code, 0);
  assert.match(stdout, /Bitcoin Network \(btc\)/);
  assert.match(stdout, /-56\.5%/);
  assert.match(stdout, /\+26\.5%/);
  assert.match(stdout, /145\.09T/, "a large figure must be compacted");
  assert.match(stdout, /the publisher's own reading of the movers/);
  assert.match(stdout, /Automated and data-embedding traffic/, "the caveat must be carried, not dropped");
});

test("the chain formatter exits non-zero on an empty snapshot, and names the fix", () => {
  const { code, stderr } = run(NET, envelope({ metrics: [] }, 0));
  assert.equal(code, 1);
  assert.match(stderr, /bitcoin-network/);
});

test("every formatter refuses input that is not JSON rather than printing nonsense", () => {
  for (const script of [CHECK, HIST, NET]) {
    const { code, stderr } = run(script, "this is not json");
    assert.equal(code, 1, `${script} should exit 1`);
    assert.match(stderr, /could not read/, `${script} should say what went wrong`);
  }
});

test("a refusal travels through the pipe instead of being reported as empty data", () => {
  const refusal = {
    ok: false,
    refused: { rule: "budget", reason: "paying $0.05 would put today at $0.55, over the $0.50 budget" },
  };
  for (const script of [CHECK, HIST, NET]) {
    const { code, stdout } = run(script, refusal);
    assert.equal(code, 2, `${script} should exit 2 on a refusal`);
    assert.match(stdout, /refused by the budget rule/);
    assert.doesNotMatch(
      stdout,
      /no days|no metrics|not in the top/,
      `${script} must not blame the data for the rules working`,
    );
  }
});
