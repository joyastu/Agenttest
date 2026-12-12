import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { DATA_BUDGET_MESSAGE, tripDataBreaker, type DataBudget } from "@/lib/apialt";

const RUN_URL = "https://api.apify.com/v2/acts";
const TIMEOUT_MS = 120_000;
const POST_USD = 0.002;
const RUN_USD = 0.0001;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ApifyActor = {
  actorId: string;
  ttlMs: number;
  maxPosts: number;
};

export const APIFY_ACTORS: Record<string, ApifyActor> = {
  "apify.linkedin-post-search": {
    actorId: "harvestapi~linkedin-post-search",
    ttlMs: 7 * DAY_MS,
    maxPosts: 20,
  },
  "apify.linkedin-profile-posts": {
    actorId: "harvestapi~linkedin-profile-posts",
    ttlMs: DAY_MS,
    maxPosts: 10,
  },
};

function token(): string {
  const raw = process.env.APIFY_TOKEN?.replace(/^\uFEFF/, "").replace(/[\r\n]+/g, "").trim() ?? "";
  const unquoted =
    raw.length >= 2 && ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
      ? raw.slice(1, -1).trim()
      : raw;
  if (!unquoted) throw new Error("Set APIFY_TOKEN in .env.");
  return unquoted;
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
  return createHash("sha256").update(`apify:${api}:${stable(params)}`).digest("hex");
}

function roundUsd(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function asCount(value: unknown, cap: number, fallback: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(cap, Math.floor(parsed));
}

export function apifyInput(api: string, params: Record<string, unknown>): Record<string, unknown> {
  const actor = APIFY_ACTORS[api];
  if (!actor) throw new Error("Unknown Apify method.");
  const maxPosts = asCount(params.maxPosts, actor.maxPosts, Math.min(10, actor.maxPosts));
  if (api === "apify.linkedin-post-search") {
    const queries = Array.isArray(params.searchQueries)
      ? params.searchQueries.filter((item): item is string => typeof item === "string" && item.trim() !== "")
      : typeof params.q === "string" && params.q.trim()
        ? [params.q.trim()]
        : [];
    return {
      searchQueries: queries,
      maxPosts,
      ...(typeof params.postedLimit === "string" && params.postedLimit ? { postedLimit: params.postedLimit } : {}),
      ...(typeof params.sortBy === "string" && params.sortBy ? { sortBy: params.sortBy } : {}),
      scrapeReactions: false,
      scrapeComments: false,
    };
  }
  const urls = Array.isArray(params.targetUrls)
    ? params.targetUrls.filter((item): item is string => typeof item === "string" && item.trim() !== "")
    : [];
  return {
    targetUrls: urls,
    maxPosts,
    scrapeReactions: false,
    scrapeComments: false,
  };
}

export function apifyEstimateUsd(api: string, params: Record<string, unknown>): number {
  const input = apifyInput(api, params);
  const maxPosts = typeof input.maxPosts === "number" ? input.maxPosts : 0;
  const queries = Array.isArray(input.searchQueries) ? input.searchQueries.length : 1;
  const targets = Array.isArray(input.targetUrls) ? Math.max(1, input.targetUrls.length) : 1;
  const units = api === "apify.linkedin-post-search" ? Math.max(1, queries) : targets;
  return roundUsd(maxPosts * units * POST_USD + RUN_USD);
}

function itemCount(data: unknown): number {
  return Array.isArray(data) ? data.length : 0;
}

export async function runApify(
  api: string,
  params: Record<string, unknown>,
  budget?: DataBudget,
): Promise<{ data: unknown; costUsd: number; cached: boolean }> {
  const actor = APIFY_ACTORS[api];
  if (!actor) throw new Error("Unknown Apify method.");
  if (budget?.blocked) {
    throw new Error(budget.blockError || "CONFIG_ERROR: Data calls are disabled for this run. Do not retry this tool.");
  }
  let headerKey: string;
  try {
    headerKey = token();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Set APIFY_TOKEN in .env.";
    throw tripDataBreaker(budget, message);
  }

  const input = apifyInput(api, params);
  const key = cacheKey(api, input);
  const cached = await prisma.apiCache.findUnique({ where: { key } });
  if (cached && cached.expiresAt.getTime() > Date.now()) {
    console.info(`[apify] api=${api} items=0 cost_usd=0.000000 cached=true`);
    return { data: cached.response, costUsd: 0, cached: true };
  }
  if (budget && budget.calls >= budget.maxCalls) throw new Error(DATA_BUDGET_MESSAGE);
  if (budget) budget.calls += 1;

  const estimate = apifyEstimateUsd(api, params);
  console.info(`[apify] api=${api} estimate_usd=${estimate.toFixed(6)}`);

  const url = `${RUN_URL}/${actor.actorId}/run-sync-get-dataset-items?token=${encodeURIComponent(headerKey)}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Apify request failed.";
    throw new Error(message);
  }
  if (response.status === 401 || response.status === 402 || response.status === 403) {
    const detail = (await response.text()).slice(0, 180) || `Apify request failed (${response.status}).`;
    throw tripDataBreaker(budget, detail);
  }
  if (!response.ok) {
    throw new Error(`Apify request failed (${response.status}).`);
  }
  const data = (await response.json()) as unknown;
  const items = itemCount(data);
  const costUsd = roundUsd(items * POST_USD);
  if (budget) budget.costUsd = roundUsd(budget.costUsd + costUsd);
  console.info(`[apify] api=${api} items=${items} cost_usd=${costUsd.toFixed(6)} cached=false`);
  await prisma.apiCache.upsert({
    where: { key },
    create: { key, api, response: data as object, expiresAt: new Date(Date.now() + actor.ttlMs) },
    update: { api, response: data as object, expiresAt: new Date(Date.now() + actor.ttlMs) },
  });
  return { data, costUsd, cached: false };
}
