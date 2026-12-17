/**
 * The refusal path, against the live API.
 *
 * Skipped unless BIQ_LIVE=1, because these read the publisher's catalog and send one unpaid
 * request. They spend nothing: every case here is refused before anything is signed, which is the
 * point of testing them.
 *
 *   BIQ_LIVE=1 npm test
 *
 * The case worth having: the x402 client runs its own spend controls before it runs a policy, and
 * a filter over an empty array never calls its callback, so the rule that refused is lost by the
 * time the client throws. A test that only checked the exit code would pass while the rule was
 * being lost. The helper reads the 402 itself before signing anything, which is what these assert.
 *
 * The helper is spawned asynchronously, not with execFileSync. One case serves a stub catalog from
 * a server in this process, and a synchronous spawn would block the event loop that server needs
 * to answer on, so the two would wait for each other.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const HELPER = "skills/blockchain-iq-chain-activity/scripts/biq-x402.mjs";
const live = Boolean(process.env.BIQ_LIVE);
const options = { skip: live ? false : "set BIQ_LIVE=1 to run the live tests" };

/**
 * A key with no history and no balance. It is never used to pay here, because every case is
 * refused first.
 *
 * Built from its parts rather than written out, so the tree-wide check for committed key material
 * does not have to carry an exception for this file. An exception is how a real key gets in.
 */
const THROWAWAY = `0x${"0".repeat(63)}1`;

async function runHelper(args, env = {}) {
  // A ledger of its own per run, so a budget case cannot depend on what this machine spent today.
  const ledger = join(mkdtempSync(join(tmpdir(), "biq-live-")), "spend.json");
  try {
    const { stdout } = await run("node", [join(ROOT, HELPER), ...args], {
      encoding: "utf8",
      env: { ...process.env, AGENT_PRIVATE_KEY: THROWAWAY, BIQ_LEDGER: ledger, ...env },
    });
    return { code: 0, stdout };
  } catch (error) {
    return {
      code: typeof error.code === "number" ? error.code : 1,
      stdout: error.stdout ?? "",
      stderr: error.stderr ?? "",
    };
  }
}

test("a cap that refuses names the cap rule, and nothing is signed", options, async () => {
  const { code, stdout } = await runHelper(["/api/x402/v1/brief"], { BIQ_MAX_PER_PAYMENT: "$0.001" });
  assert.equal(code, 2, "a refusal exits 2");
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.refused.rule, "cap", "the rule must survive the client throwing");
  assert.match(parsed.refused.reason, /over the \$0\.001000 per-payment cap/);
  assert.equal(parsed.clientSaid, null, "refused before the client was called, so it said nothing");
  assert.equal(parsed.refused.rules.length, 1, "one entry per distinct refusal, not one per rail");
});

test("a budget already spent names the budget rule", options, async () => {
  const { code, stdout } = await runHelper(["/api/x402/v1/brief"], { BIQ_DAILY_BUDGET: "$0.001" });
  assert.equal(code, 2);
  const parsed = JSON.parse(stdout);
  // The brief is $0.01 and the default cap is $0.10, so the cap passes and the budget is what
  // refuses. Asserting "cap" here would have passed for the wrong reason.
  assert.equal(parsed.refused.rule, "budget");
  assert.match(parsed.refused.reason, /over the \$0\.001000 budget/);
});

test("a payTo that is not in the published index names the recipient rule", options, async () => {
  // The third rule is the one the x402 client does not provide and the one Blockchain IQ states
  // last, so it is the one that needs a test of its own. A catalog that lists a different address
  // stands in for a 402 whose payTo was supplied by whoever answered the request.
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({ paymentRails: [{ payTo: `0x${"d".repeat(40)}`, network: "eip155:8453" }] }),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const { code, stdout } = await runHelper(["/api/x402/v1/brief"], {
      BIQ_CATALOG_URL: `http://127.0.0.1:${port}/api/x402/v1`,
    });
    assert.equal(code, 2);
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.refused.rule, "recipient");
    assert.match(parsed.refused.reason, /is not in the index published at/);
    assert.equal(parsed.clientSaid, null, "refused before the client was called");
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test("a probe pays nothing and reports the terms", options, async () => {
  const { code, stdout } = await runHelper(["--probe", "/api/x402/v1/brief"]);
  assert.equal(code, 0);
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.status, 402);
  assert.equal(parsed.paid, "nothing");
  const base = (parsed.terms?.accepts ?? []).find((a) => a.network === "eip155:8453");
  assert.ok(base, "the terms must offer Base");
  assert.equal(base.payTo, "0x617dA9383fbA67e86137BC4924b8b7E400fB7C9e", "the published address");
});

test("the free sample needs no wallet at all", options, async () => {
  const { code, stdout } = await runHelper(["--free-sample"], { AGENT_PRIVATE_KEY: "" });
  assert.equal(code, 0);
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.paid, "free");
  assert.ok(parsed.status === 200 || parsed.status === 503, `got HTTP ${parsed.status}`);
});
