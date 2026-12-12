import { Prisma } from "@prisma/client";
import type { RunnableConfig } from "@langchain/core/runnables";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { tool } from "langchain";
import { prisma } from "@/lib/db";
import { needsApproval, toolSpec } from "@/lib/tools/registry";

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const PREVIEW_ITEMS = 3;
const PREVIEW_CHARS = 300;
const PAGE_PREVIEW_CHARS = 1500;
const CHUNK_CHARS = 800;
const CHUNK_OVERLAP = 100;

export type ResultScope = {
  userId: string;
  chatId: string;
  runId: string;
};

function cutoff(): Date {
  return new Date(Date.now() - KEEP_MS);
}

export async function purgeExpiredResults(): Promise<void> {
  await prisma.toolResult.deleteMany({ where: { createdAt: { lt: cutoff() } } });
}

export function scopeFrom(config: RunnableConfig | undefined): ResultScope | undefined {
  const raw = config?.configurable;
  if (!raw || typeof raw !== "object") return undefined;
  const userId = typeof raw.userId === "string" ? raw.userId : "";
  const chatId = typeof raw.chatId === "string" ? raw.chatId : typeof raw.thread_id === "string" ? raw.thread_id : "";
  const runId = typeof raw.runId === "string" ? raw.runId : "";
  if (!userId || !chatId || !runId) return undefined;
  return { userId, chatId, runId };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

function isObjectItem(value: unknown): boolean {
  return Boolean(value) && typeof value === "object";
}

function collectObjectArrays(value: unknown, depth: number, found: Array<{ depth: number; items: unknown[] }>) {
  if (Array.isArray(value)) {
    if (value.length > 0 && value.every(isObjectItem)) found.push({ depth, items: value });
    for (const item of value) collectObjectArrays(item, depth + 1, found);
    return;
  }
  const record = asRecord(value);
  if (!record) return;
  for (const child of Object.values(record)) collectObjectArrays(child, depth + 1, found);
}

export function itemsOf(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") return raw ? [raw] : [];
  const found: Array<{ depth: number; items: unknown[] }> = [];
  collectObjectArrays(raw, 0, found);
  found.sort((left, right) => right.items.length - left.items.length || left.depth - right.depth);
  if (found[0]) return found[0].items;
  const record = asRecord(raw);
  if (record) return [record];
  return raw == null ? [] : [raw];
}

function collectPaths(value: unknown, prefix: string, into: Set<string>) {
  if (Array.isArray(value)) {
    for (const item of value) collectPaths(item, prefix, into);
    return;
  }
  const record = asRecord(value);
  if (!record) {
    if (prefix) into.add(prefix);
    return;
  }
  const keys = Object.keys(record);
  if (keys.length === 0 && prefix) into.add(prefix);
  for (const key of keys) {
    const path = prefix ? `${prefix}.${key}` : key;
    into.add(path);
    collectPaths(record[key], path, into);
  }
}

export function fieldPaths(items: unknown[]): string[] {
  const paths = new Set<string>();
  for (const item of items) collectPaths(item, "", paths);
  return [...paths].sort();
}

export function valueAt(item: unknown, path: string): unknown {
  if (!path) return item;
  let current: unknown = item;
  for (const part of path.split(".")) {
    if (Array.isArray(current)) {
      const found = current.map((entry) => valueAt(entry, part)).find((entry) => entry !== undefined);
      current = found;
      continue;
    }
    const record = asRecord(current);
    if (!record || !(part in record)) return undefined;
    current = record[part];
  }
  return current;
}

function clipPreview(value: unknown): unknown {
  if (typeof value === "string") return value.length > PREVIEW_CHARS ? `${value.slice(0, PREVIEW_CHARS)}…` : value;
  if (Array.isArray(value)) return value.map((item) => clipPreview(item));
  const record = asRecord(value);
  if (!record) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) out[key] = clipPreview(child);
  return out;
}

export function pageTextOf(raw: unknown): string {
  if (typeof raw === "string") return raw;
  const record = asRecord(raw);
  if (!record) return "";
  if (typeof record.rawContent === "string") return record.rawContent;
  if (typeof record.text === "string") return record.text;
  const results = record.results;
  if (Array.isArray(results)) {
    const first = asRecord(results[0]);
    if (first && typeof first.rawContent === "string") return first.rawContent;
    if (first && typeof first.content === "string" && results.length === 1) return first.content;
  }
  return "";
}

export function buildReceipt(input: {
  id: string;
  tool: string;
  raw: unknown;
  itemCount: number;
  fields: string[];
  cached?: boolean;
  args?: unknown;
}): Record<string, unknown> {
  const items = itemsOf(input.raw);
  const page = input.tool === "fetch_page" ? pageTextOf(input.raw) : "";
  const receipt: Record<string, unknown> = {
    result_id: input.id,
    tool: input.tool,
    itemCount: input.itemCount,
    fields: input.fields,
  };
  if (input.itemCount === 0) {
    receipt.inputUsed = input.args ?? {};
    receipt.hint =
      "0 items for this input; this is a valid result — do not retry with the same entity unless the input was wrong";
  }
  if (page) {
    receipt.text = page.length > PAGE_PREVIEW_CHARS ? `${page.slice(0, PAGE_PREVIEW_CHARS)}…` : page;
    receipt.length = page.length;
  } else {
    receipt.preview = items.slice(0, PREVIEW_ITEMS).map((item) => clipPreview(item));
  }
  if (input.cached) receipt.cached = true;
  return receipt;
}

export async function storeToolResult(
  config: RunnableConfig | undefined,
  tool: string,
  args: unknown,
  raw: unknown,
  cached = false,
): Promise<string> {
  const scope = scopeFrom(config);
  if (!scope) return "Tool result could not be stored.";
  await purgeExpiredResults();
  const items = itemsOf(raw);
  const fields = fieldPaths(items);
  const saved = await prisma.toolResult.create({
    data: {
      runId: scope.runId,
      chatId: scope.chatId,
      userId: scope.userId,
      tool,
      args: (args ?? {}) as Prisma.InputJsonValue,
      raw: raw as Prisma.InputJsonValue,
      itemCount: items.length,
      fields,
    },
  });
  const receipt = buildReceipt({
    id: saved.id,
    tool,
    raw,
    itemCount: items.length,
    fields,
    cached,
    args,
  });
  const text = JSON.stringify(receipt);
  console.log(`[chat] receipt tool=${tool} items=${items.length} receipt_chars=${text.length}`);
  return text;
}

async function ownedResult(scope: ResultScope, resultId: string) {
  await purgeExpiredResults();
  return prisma.toolResult.findFirst({
    where: { id: resultId, userId: scope.userId, chatId: scope.chatId, createdAt: { gte: cutoff() } },
  });
}

function compareValues(left: unknown, right: unknown): number {
  if (typeof left === "number" && typeof right === "number") return left - right;
  const leftNumber = typeof left === "string" && left.trim() !== "" ? Number(left) : NaN;
  const rightNumber = typeof right === "string" && right.trim() !== "" ? Number(right) : NaN;
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber;
  return String(left ?? "").localeCompare(String(right ?? ""));
}

function matches(item: unknown, field: string, op: string, value: unknown): boolean {
  const current = valueAt(item, field);
  if (op === "eq") return current === value || String(current) === String(value);
  if (op === "neq") return !(current === value || String(current) === String(value));
  if (op === "contains") return String(current ?? "").toLowerCase().includes(String(value ?? "").toLowerCase());
  const order = compareValues(current, value);
  if (op === "gt") return order > 0;
  if (op === "gte") return order >= 0;
  if (op === "lt") return order < 0;
  if (op === "lte") return order <= 0;
  return false;
}

const CONCISE_STRING_CAP = 300;
const DETAILED_CHAR_CAP = 8000;
const DETAILED_NOTE =
  "\n\nResponse capped at 8000 characters. Call result_get with an index, or result_query with fields, to page for more.";

function conciseValue(value: unknown, depth: number): unknown {
  if (typeof value === "string") return value.length > CONCISE_STRING_CAP ? value.slice(0, CONCISE_STRING_CAP) : value;
  if (typeof value === "number" || typeof value === "boolean" || value == null) return value;
  if (Array.isArray(value)) {
    if (depth >= 1) return { count: value.length };
    return value.slice(0, 3).map((item) => conciseValue(item, depth + 1));
  }
  const record = asRecord(value);
  if (!record) return value;
  const keys = Object.keys(record).slice(0, depth >= 1 ? 8 : 12);
  const out: Record<string, unknown> = {};
  for (const key of keys) out[key] = conciseValue(record[key], depth + 1);
  return out;
}

export function formatStoredItems(items: unknown[], format: "concise" | "detailed"): string {
  const body = format === "concise" ? items.map((item) => conciseValue(item, 0)) : items;
  const text = JSON.stringify(body);
  if (format === "detailed" && text.length > DETAILED_CHAR_CAP) return `${text.slice(0, DETAILED_CHAR_CAP)}${DETAILED_NOTE}`;
  return text;
}

function pickFields(item: unknown, fields: string[] | undefined): unknown {
  if (!fields || fields.length === 0) return item;
  const picked: Record<string, unknown> = {};
  for (const field of fields) picked[field] = valueAt(item, field);
  return picked;
}

export async function queryStoredResult(
  scope: ResultScope,
  input: {
    result_id: string;
    sort_by?: string;
    order?: string;
    filter?: { field: string; op: string; value: unknown };
    fields?: string[];
    full?: boolean;
    limit?: number;
    response_format?: string;
  },
): Promise<string> {
  const row = await ownedResult(scope, input.result_id);
  if (!row) return "Result not found.";
  let items = itemsOf(row.raw);
  if (input.filter) {
    items = items.filter((item) => matches(item, input.filter!.field, input.filter!.op, input.filter!.value));
  }
  if (input.sort_by) {
    const direction = input.order === "asc" ? 1 : -1;
    items = [...items].sort((left, right) => direction * compareValues(valueAt(left, input.sort_by!), valueAt(right, input.sort_by!)));
  }
  const limit = Math.min(10, Math.max(1, Math.floor(input.limit ?? 10)));
  const format = input.response_format === "detailed" || input.full === true ? "detailed" : "concise";
  const selected = items.slice(0, limit).map((item) => pickFields(item, input.fields));
  const text = formatStoredItems(selected, format);
  console.log(`[chat] result_query result_id=${row.id} items=${selected.length} chars=${text.length} format=${format}`);
  return text;
}

export async function getStoredItem(
  scope: ResultScope,
  resultId: string,
  index: number,
  responseFormat?: string,
): Promise<string> {
  const row = await ownedResult(scope, resultId);
  if (!row) return "Result not found.";
  const items = itemsOf(row.raw);
  if (!Number.isInteger(index) || index < 0 || index >= items.length) return "No item at that index.";
  const format = responseFormat === "detailed" ? "detailed" : "concise";
  const text = formatStoredItems([items[index]], format);
  console.log(`[chat] result_get result_id=${row.id} index=${index} chars=${text.length} format=${format}`);
  return text;
}

export async function listRunResults(userId: string, runId: string): Promise<Array<{ id: string; tool: string; itemCount: number }>> {
  if (!userId || !runId) return [];
  return prisma.toolResult.findMany({
    where: { userId, runId },
    select: { id: true, tool: true, itemCount: true },
    orderBy: { createdAt: "asc" },
  });
}

function chunksOf(text: string): string[] {
  if (!text) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(text.length, start + CHUNK_CHARS);
    chunks.push(text.slice(start, end));
    if (end >= text.length) break;
    start = end - CHUNK_OVERLAP;
  }
  return chunks;
}

function rawFromInvoke(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  if (value && typeof value === "object" && "content" in value) {
    const content = (value as { content?: unknown }).content;
    if (typeof content === "string") return rawFromInvoke(content);
  }
  return value;
}

export function storeComposioReads(tools: StructuredToolInterface[]): StructuredToolInterface[] {
  return tools.map((item) => {
    if (item.name === "connect_app" || needsApproval(item.name)) return item;
    const spec = toolSpec(item.name);
    if (spec && spec.sideEffect !== "read") return item;
    if (spec?.provider && spec.provider !== "composio") return item;
    const schema = "schema" in item ? (item as { schema?: unknown }).schema : undefined;
    if (!schema) return item;
    return tool(
      async (args, config) => {
        const raw = await item.invoke(args, config);
        return storeToolResult(config, item.name, args, rawFromInvoke(raw));
      },
      {
        name: item.name,
        description: item.description,
        schema: schema as never,
      },
    );
  });
}

export async function searchStoredResult(
  scope: ResultScope,
  resultId: string,
  query: string,
  limit: number,
): Promise<string> {
  const row = await ownedResult(scope, resultId);
  if (!row) return "Result not found.";
  const page = pageTextOf(row.raw);
  const source = page || (typeof row.raw === "string" ? row.raw : JSON.stringify(row.raw));
  const chunks = chunksOf(source);
  const take = Math.min(5, Math.max(1, Math.floor(limit)));
  if (chunks.length === 0 || query.trim() === "") return "[]";
  const rows = await prisma.$queryRaw<Array<{ chunk: string; rank: number }>>(Prisma.sql`
    SELECT value AS chunk,
           ts_rank(to_tsvector('english', value), plainto_tsquery('english', ${query})) AS rank
    FROM jsonb_array_elements_text(${JSON.stringify(chunks)}::jsonb) AS value
    WHERE to_tsvector('english', value) @@ plainto_tsquery('english', ${query})
    ORDER BY rank DESC
    LIMIT ${take}
  `);
  const text = JSON.stringify(rows.map((item) => ({ text: item.chunk, rank: item.rank })));
  console.log(`[chat] result_search result_id=${row.id} chunks=${rows.length} chars=${text.length}`);
  return text;
}
