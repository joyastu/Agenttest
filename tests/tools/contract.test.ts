import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { apiAltCatalog } from "../../lib/apialt/catalog";
import { buildReceipt, fieldPaths, itemsOf, valueAt } from "../../lib/tool-results";
import { exampleCall, validateMethodParams, validationFailureCount } from "../../lib/tools/contract";
import {
  linkedinCompany,
  linkedinProfile,
  normalizeDate,
  normalizeLimit,
  normalizeUrl,
} from "../../lib/tools/normalize";
import { toolSpec } from "../../lib/tools/registry";
import { toolExamples, toolInputSchemas } from "../../lib/tools/schemas";
import { z } from "zod";

const orgs = { organizations: [{ id: "12345", vanityName: "openai", name: "OpenAI" }] };

test("linkedin profile normalizer accepts a url, public id, and urn", () => {
  const url = linkedinProfile("https://www.linkedin.com/in/williamhgates/");
  const id = linkedinProfile("williamhgates");
  const urn = linkedinProfile("urn:li:person:williamhgates");
  assert.deepEqual(url, { publicId: "williamhgates", url: "https://www.linkedin.com/in/williamhgates/" });
  assert.deepEqual(id, url);
  assert.deepEqual(urn, url);
  assert.equal(linkedinProfile("https://www.linkedin.com/company/openai/"), null);
});

test("linkedin company normalizer accepts a url, slug, numeric id, and urn", () => {
  assert.deepEqual(linkedinCompany("https://www.linkedin.com/company/openai/"), {
    slug: "openai",
    url: "https://www.linkedin.com/company/openai/",
  });
  assert.deepEqual(linkedinCompany("openai"), { slug: "openai", url: "https://www.linkedin.com/company/openai/" });
  assert.deepEqual(linkedinCompany("12345"), { id: "12345", url: "https://www.linkedin.com/company/12345/" });
  assert.deepEqual(linkedinCompany("12345", orgs), { slug: "openai", url: "https://www.linkedin.com/company/openai/" });
  assert.deepEqual(linkedinCompany("urn:li:organization:12345", orgs), {
    slug: "openai",
    url: "https://www.linkedin.com/company/openai/",
  });
});

test("url, date, and limit normalizers", () => {
  assert.equal(normalizeUrl("example.com/a"), "https://example.com/a");
  assert.equal(normalizeDate("2026-01-01"), "2026-01-01T00:00:00.000Z");
  assert.equal(normalizeLimit(50, 10), 10);
  assert.equal(normalizeLimit(0, 10), 1);
});

test("profile posts accept a profile url, public id, or company url", () => {
  const method = apiAltCatalog.find((item) => item.id === "apify.linkedin-profile-posts");
  assert.ok(method);
  const urls = (result: ReturnType<typeof validateMethodParams>) =>
    "params" in result && Array.isArray(result.params.targetUrls) ? result.params.targetUrls : null;
  const fromUrl = validateMethodParams(method, { targetUrls: ["https://www.linkedin.com/in/williamhgates"] });
  const fromId = validateMethodParams(method, { profile_id: "williamhgates" });
  const fromCompany = validateMethodParams(method, { company: "https://www.linkedin.com/company/openai/posts" });
  const fromNumeric = validateMethodParams(method, { company: "12345" }, orgs);
  assert.deepEqual(urls(fromUrl), ["https://www.linkedin.com/in/williamhgates/"]);
  assert.deepEqual(urls(fromId), ["https://www.linkedin.com/in/williamhgates/"]);
  assert.deepEqual(urls(fromCompany), ["https://www.linkedin.com/company/openai/"]);
  assert.deepEqual(urls(fromNumeric), ["https://www.linkedin.com/company/openai/"]);
});

test("every catalog method example validates and a bad call does not look like success", () => {
  for (const method of apiAltCatalog) {
    const example = validateMethodParams(method, exampleCall(method));
    assert.equal("error" in example, false, method.id);
    const bad = validateMethodParams(method, { not_a_field: "x" });
    assert.equal("error" in bad && bad.error, "INVALID_PARAMS", method.id);
    if ("error" in bad) {
      assert.equal(bad.method, method.id);
      assert.equal(typeof bad.expected, "string");
      assert.ok(bad.expected.includes("Example:"));
      assert.deepEqual(bad.received, { not_a_field: "x" });
    }
    const required = method.params.filter((param) => param.required);
    if (required.length > 0) {
      const missing = validateMethodParams(method, {});
      assert.equal("error" in missing && missing.error, "INVALID_PARAMS", method.id);
    }
  }
  assert.ok(validationFailureCount("apify.linkedin-profile-posts") > 0);
});

function descriptions(schema: z.ZodType): string[] {
  const own = schema.description ? [schema.description] : [];
  if (schema instanceof z.ZodObject) {
    return Object.values(schema.shape).flatMap((field) => descriptions(field as z.ZodType));
  }
  if ("unwrap" in schema && typeof schema.unwrap === "function") {
    return [...own, ...descriptions(schema.unwrap() as z.ZodType)];
  }
  return own;
}

test("every registered tool schema has an example on each field", () => {
  for (const [id, schema] of Object.entries(toolInputSchemas)) {
    assert.ok(toolSpec(id), id);
    const fields = descriptions(schema);
    if (Object.keys(schema.shape).length > 0) assert.ok(fields.length > 0, id);
    for (const field of fields) assert.match(field, /Example:/, id);
    const example = toolExamples[id as keyof typeof toolExamples];
    assert.equal(schema.safeParse(example).success, true, id);
  }
});

test("a saved provider sample becomes a receipt without a mapper", () => {
  const sample = JSON.parse(readFileSync("docs/samples/apify-post-search.json", "utf8")) as unknown;
  const items = itemsOf(sample);
  const fields = fieldPaths(items);
  const receipt = buildReceipt({
    id: "sample",
    tool: "apify.linkedin-post-search",
    raw: sample,
    itemCount: items.length,
    fields,
    args: { searchQueries: ["AI agents"], maxPosts: 5 },
  });
  assert.ok(fields.includes("engagement.likes"));
  assert.ok(fields.includes("engagement.comments"));
  assert.equal(valueAt(items[0], "engagement.likes") !== undefined, true);
  assert.equal(receipt.itemCount, items.length);
  const empty = buildReceipt({
    id: "empty",
    tool: "apify.linkedin-profile-posts",
    raw: [],
    itemCount: 0,
    fields: [],
    args: { targetUrls: ["https://www.linkedin.com/in/williamhgates/"] },
  });
  assert.deepEqual(empty.inputUsed, { targetUrls: ["https://www.linkedin.com/in/williamhgates/"] });
  assert.equal(
    empty.hint,
    "0 items for this input; this is a valid result — do not retry with the same entity unless the input was wrong",
  );
});
