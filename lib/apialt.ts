import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";

const RUN_URL = "https://app.apialt.com/api/v1/run";
const CREDIT_USD = 0.0004;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CONCURRENT = 5;
const MAX_RETRIES = 2;

export const IMAGE_CREDITS = 250;
export const IMAGE_COST_USD = IMAGE_CREDITS * CREDIT_USD;

export type DataBudget = {
  calls: number;
  costUsd: number;
  imageCostUsd: number;
  maxCalls: number;
  blocked: boolean;
  blockError: string;
  warned: boolean;
};

export function createDataBudget(cap?: number): DataBudget {
  const raw = process.env.APIALT_MAX_CALLS_PER_RUN?.trim();
  const parsed = typeof cap === "number" ? cap : raw ? Number(raw) : 8;
  const maxCalls = Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 8;
  return { calls: 0, costUsd: 0, imageCostUsd: 0, maxCalls, blocked: false, blockError: "", warned: false };
}

export const DATA_BUDGET_MESSAGE = "Data call budget used up. Answer with what you have.";

type RunOptions = {
  budget?: DataBudget;
  kind?: "data" | "image";
};

let active = 0;
const waiters: Array<() => void> = [];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  active += 1;
  try {
    return await work();
  } finally {
    active -= 1;
    const next = waiters.shift();
    if (next) next();
  }
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => stable(item)).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stable(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function cacheKey(api: string, params: Record<string, unknown>): string {
  return createHash("sha256").update(`${api}:${stable(params)}`).digest("hex");
}

function ttlMs(api: string): number {
  if (api === "linkedin.profile-posts" || api === "linkedin.post-comments") return DAY_MS;
  return 7 * DAY_MS;
}

function roundUsd(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function apiKey(): string {
  const key = process.env.APIALT_API_KEY?.replace(/^\uFEFF/, "").replace(/[\r\n]+/g, "").trim() ?? "";
  const unquoted =
    key.length >= 2 && ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'")))
      ? key.slice(1, -1).trim()
      : key;
  if (!unquoted) throw new Error("Set APIALT_API_KEY in .env.");
  return unquoted;
}

export function tripDataBreaker(budget: DataBudget | undefined, message: string): Error {
  return tripBreaker(budget, message);
}

function tripBreaker(budget: DataBudget | undefined, message: string): Error {
  const error = `CONFIG_ERROR: ${message}. Do not retry this tool.`;
  if (budget) {
    budget.blocked = true;
    budget.blockError = error;
    if (!budget.warned) {
      budget.warned = true;
      console.warn(`[apialt] WARN ${message}`);
    }
  } else {
    console.warn(`[apialt] WARN ${message}`);
  }
  return new Error(error);
}

function charge(budget: DataBudget | undefined, kind: "data" | "image", credits: number) {
  if (!budget || credits <= 0) return;
  const usd = roundUsd(credits * CREDIT_USD);
  if (kind === "image") budget.imageCostUsd = roundUsd(budget.imageCostUsd + usd);
  else budget.costUsd = roundUsd(budget.costUsd + usd);
}

async function readError(response: Response): Promise<string> {
  const raw = await response.text();
  try {
    const parsed = JSON.parse(raw) as { error?: unknown; error_description?: unknown };
    const error = typeof parsed.error === "string" ? parsed.error : "";
    const description = typeof parsed.error_description === "string" ? parsed.error_description : "";
    return [error, description].filter(Boolean).join(": ") || `ApiAlt request failed (${response.status}).`;
  } catch {
    return `ApiAlt request failed (${response.status}).`;
  }
}

export async function runApiAlt(
  api: string,
  params: Record<string, unknown>,
  options: RunOptions = {},
): Promise<{ data: unknown; credits: number; costUsd: number; cached: boolean }> {
  const kind = options.kind ?? "data";
  const budget = options.budget;
  if (budget?.blocked) {
    throw new Error(budget.blockError || "CONFIG_ERROR: ApiAlt is disabled for this run. Do not retry this tool.");
  }
  let headerKey: string;
  try {
    headerKey = apiKey();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Set APIALT_API_KEY in .env.";
    throw tripBreaker(budget, message);
  }
  if (kind === "data") {
    const key = cacheKey(api, params);
    const cached = await prisma.apiCache.findUnique({ where: { key } });
    if (cached && cached.expiresAt.getTime() > Date.now()) {
      console.info(`[apialt] api=${api} credits_charged=0 cost_usd=0.000000 cached=true`);
      const stored = cached.response as { data?: unknown };
      return { data: stored?.data ?? cached.response, credits: 0, costUsd: 0, cached: true };
    }
  }
  if (budget && budget.calls >= budget.maxCalls) {
    throw new Error(DATA_BUDGET_MESSAGE);
  }
  if (budget) budget.calls += 1;

  const body = JSON.stringify({ api, params });
  let lastError = "ApiAlt request failed.";
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    let response: Response;
    try {
      response = await withSlot(() =>
        fetch(RUN_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-API-Key": headerKey,
          },
          body,
        }),
      );
    } catch {
      if (attempt === MAX_RETRIES) throw new Error(lastError);
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if (response.status === 401 || response.status === 402 || response.status === 403) {
      throw tripBreaker(budget, await readError(response));
    }
    const retry = response.status === 429 || response.status >= 500;
    if (!response.ok) {
      lastError = await readError(response);
      if (!retry || attempt === MAX_RETRIES) throw new Error(lastError);
      await sleep(500 * 2 ** attempt);
      continue;
    }
    const parsed = (await response.json()) as {
      ok?: unknown;
      credits_charged?: unknown;
      data?: unknown;
      error?: unknown;
    };
    if (parsed.ok === false) {
      const message = typeof parsed.error === "string" ? parsed.error : "ApiAlt request failed.";
      throw new Error(message);
    }
    const credits = typeof parsed.credits_charged === "number" ? parsed.credits_charged : 0;
    const costUsd = roundUsd(credits * CREDIT_USD);
    charge(budget, kind, credits);
    console.info(`[apialt] api=${api} credits_charged=${credits} cost_usd=${costUsd.toFixed(6)} cached=false`);
    if (kind === "data") {
      const key = cacheKey(api, params);
      const expiresAt = new Date(Date.now() + ttlMs(api));
      await prisma.apiCache.upsert({
        where: { key },
        create: { key, api, response: parsed as object, expiresAt },
        update: { api, response: parsed as object, expiresAt },
      });
    }
    return { data: parsed.data ?? parsed, credits, costUsd, cached: false };
  }
  throw new Error(lastError);
}
