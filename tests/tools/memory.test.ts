import assert from "node:assert/strict";
import test from "node:test";
import { formatMemoryBlock, normalizeSubject, rowsForRequest, type MemoryRow } from "../../lib/tools/memory";

const now = Date.parse("2026-06-01T00:00:00.000Z");

function row(partial: Partial<MemoryRow> & Pick<MemoryRow, "kind" | "content">): MemoryRow {
  return { subject: null, expiresAt: null, ...partial };
}

const org = {
  type: "linkedin_org",
  key: "101235386",
  label: "OpenAI",
  fields: { slug: "openai", url: "https://www.linkedin.com/company/openai/" },
};

test("blank subject is stored as null", () => {
  assert.equal(normalizeSubject(undefined), null);
  assert.equal(normalizeSubject("  "), null);
  assert.equal(normalizeSubject(" linkedin_org:101235386 "), "linkedin_org:101235386");
});

test("a request that names an entity preloads that subject and unscoped memory", () => {
  const rows = [
    row({ kind: "profile", content: "general profile" }),
    row({ kind: "playbook", subject: "linkedin_org:101235386", content: "org playbook" }),
    row({ kind: "playbook", subject: "linkedin_org:999", content: "other playbook" }),
  ];
  const selected = rowsForRequest(rows, "Write a post for https://www.linkedin.com/company/openai/", [org]);
  assert.equal(selected.focused, true);
  assert.deepEqual(
    selected.rows.map((item) => item.subject),
    [null, "linkedin_org:101235386"],
  );
});

test("a request with no entity preloads every subject in compact form", () => {
  const long = "x".repeat(800);
  const rows = [
    row({ kind: "profile", content: "general profile" }),
    row({ kind: "playbook", subject: "linkedin_org:101235386", content: long }),
    row({ kind: "playbook", subject: "linkedin_org:999", content: "other" }),
  ];
  const selected = rowsForRequest(rows, "What should I post this week?", [org]);
  assert.equal(selected.focused, false);
  assert.equal(selected.rows.length, 3);
  const block = formatMemoryBlock(["profile", "playbook", "insight"], selected.rows, false, now);
  assert.match(block, /^Saved memory:\nprofile: general profile\nplaybook \[linkedin_org:101235386\]: x{400}\nplaybook \[linkedin_org:999\]: other\ninsight: \(none\)$/);
});

test("a named subject is preloaded in full and expired memory stays marked", () => {
  const long = "y".repeat(800);
  const rows = [
    row({
      kind: "playbook",
      subject: "linkedin_org:101235386",
      content: long,
      expiresAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
  ];
  const selected = rowsForRequest(rows, "Use linkedin_org:101235386", []);
  const block = formatMemoryBlock(["playbook"], selected.rows, selected.focused, now);
  assert.equal(block, "Saved memory:\nplaybook [linkedin_org:101235386]: expired");
});
