/**
 * The Bankr skill format, held to the published spec.
 *
 * Bankr's docs are exact about this: "A folder without a valid catalog.json, or whose SKILL.md has
 * no description, is skipped and won't appear in the Bankr catalog." A skill that is silently
 * dropped from the catalog is worse than one that never shipped, so the format is tested rather
 * than assumed.
 *
 * These tests touch no network, sign nothing and spend nothing.
 *
 * Spec: https://docs.bankr.bot/skills/in-bankr/skill-format/
 *       https://docs.bankr.bot/skills/for-other-agents/contributing-skills/
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS_DIR = join(ROOT, "skills");

const skillNames = readdirSync(SKILLS_DIR).filter((name) =>
  statSync(join(SKILLS_DIR, name)).isDirectory(),
);

/** Parse the YAML frontmatter of a SKILL.md, enough for the fields the spec requires. */
function frontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split("\n")) {
    const kv = line.match(/^([a-zA-Z0-9_.-]+):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].trim();
  }
  return fields;
}

test("the package holds at least three skills, which is the contest minimum", () => {
  assert.ok(skillNames.length >= 3, `found ${skillNames.length} skills, the slot asks for 3 or more`);
});

for (const slug of skillNames) {
  const dir = join(SKILLS_DIR, slug);

  test(`${slug}: has the files the spec requires`, () => {
    assert.ok(existsSync(join(dir, "SKILL.md")), "SKILL.md is required");
    assert.ok(existsSync(join(dir, "catalog.json")), "catalog.json is required");
    assert.ok(existsSync(join(dir, "logo.svg")), "logo.svg is recommended and this package ships one");
  });

  test(`${slug}: SKILL.md has a name and a description, and the name is the folder`, () => {
    const fields = frontmatter(readFileSync(join(dir, "SKILL.md"), "utf8"));
    assert.ok(fields, "SKILL.md must open with YAML frontmatter");
    assert.equal(fields.name, slug, "the frontmatter name must equal the folder name");
    assert.ok(fields.description, "a missing description means Bankr skips the skill");
    assert.ok(fields.description.length > 40, "the description is what an agent reads to pick the skill");
    assert.match(fields.description, /^[A-Z]/, "it should read as a sentence");
  });

  test(`${slug}: catalog.json validates and its slug is the folder name`, () => {
    const catalog = JSON.parse(readFileSync(join(dir, "catalog.json"), "utf8"));
    assert.equal(catalog.schemaVersion, 1);
    assert.equal(catalog.slug, slug, "the catalog slug must equal the folder name");
    assert.ok(catalog.provider, "provider is required");
    assert.ok(catalog.providerUrl, "providerUrl is required");
    assert.ok(catalog.logo, "logo is required");
    assert.ok(existsSync(join(dir, catalog.logo)), "the logo it names must exist");
    assert.ok(catalog.demo?.title && catalog.demo?.language && catalog.demo?.code, "demo needs title, language and code");
    assert.ok(Array.isArray(catalog.setup) && catalog.setup.length > 0, "setup must be a non-empty list");
    assert.equal(catalog.install?.type, "external", "these skills live in this repo, not BankrBot/skills");
    assert.ok(catalog.install?.command, "install needs a command");
    assert.match(catalog.install.command, new RegExp(`tree/main/skills/${slug}`), "the install URL must point at the skill folder");
  });

  test(`${slug}: every reference the SKILL.md points at exists`, () => {
    const body = readFileSync(join(dir, "SKILL.md"), "utf8");
    const referenced = [...body.matchAll(/references\/([a-zA-Z0-9_.-]+\.md)/g)].map((m) => m[1]);
    for (const name of referenced) {
      assert.ok(existsSync(join(dir, "references", name)), `references/${name} is named in SKILL.md but missing`);
    }
  });

  test(`${slug}: the size limits Bankr sets are respected`, () => {
    const skillSize = statSync(join(dir, "SKILL.md")).size;
    assert.ok(skillSize < 1_000_000, `SKILL.md is ${skillSize} bytes, the cap is 1 MB`);
    const refs = join(dir, "references");
    if (!existsSync(refs)) return;
    for (const name of readdirSync(refs)) {
      const size = statSync(join(refs, name)).size;
      assert.ok(size < 100_000, `references/${name} is ${size} bytes, the cap is 100 KB`);
    }
  });
}

test("the payment helper is the same file in every skill, so the rules cannot drift", () => {
  const copies = skillNames.map((slug) => join(SKILLS_DIR, slug, "scripts", "biq-x402.mjs"));
  for (const copy of copies) assert.ok(existsSync(copy), `${copy} is missing`);
  const first = readFileSync(copies[0], "utf8");
  for (const copy of copies.slice(1)) {
    assert.equal(readFileSync(copy, "utf8"), first, "a skill that drifts from the tested helper is untested code");
  }
});

test("no secret material is committed anywhere in the tree", () => {
  const offenders = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === ".git") continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (name === "package-lock.json") continue;
      const text = readFileSync(full, "utf8");
      // A hash cited inside a link is public by definition; a private key is never written as a
      // URL. Everything else is scanned as it stands, so a key pasted into prose or code still
      // trips this. The pattern itself appears in this test, which is why the check reads the
      // other files.
      const prose = text.replace(/https?:\/\/\S+/g, "");
      if (/0x[0-9a-fA-F]{64}/.test(prose) || /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(prose)) {
        offenders.push(full.replace(`${ROOT}/`, ""));
      }
    }
  };
  walk(ROOT);
  assert.deepEqual(offenders, [], `secret material found in: ${offenders.join(", ")}`);
});

test("every skill says the key is never printed, stored or asked for", () => {
  for (const slug of skillNames) {
    const body = readFileSync(join(SKILLS_DIR, slug, "SKILL.md"), "utf8");
    assert.match(body, /never ask for, print or store the private key/i, `${slug} must say this`);
  }
});
