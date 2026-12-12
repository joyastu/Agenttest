export type ChatModel = {
  id: string;
  name: string;
  label: string;
};

export type ListedModel = {
  id: string;
  name: string;
  promptPricePerM: number | null;
  completionPricePerM: number | null;
  contextLength: number | null;
};

// Used only when the OpenRouter catalog request fails.
export const MODELS: ChatModel[] = [
  { id: "replace-me/cheap", name: "Cheap", label: "cheap" },
  { id: "replace-me/fast", name: "Fast", label: "fast" },
  { id: "replace-me/balanced", name: "Balanced", label: "balanced" },
  { id: "replace-me/smart", name: "Smart", label: "smart" },
];

const CACHE_MS = 6 * 60 * 60 * 1000;
const DEFAULT_MAX_PRICE = 5;

type Catalog = {
  models: ListedModel[];
  defaultModelId: string | null;
};

let cache: { expiresAt: number; catalog: Catalog } | null = null;
let pending: Promise<Catalog> | null = null;

function maxPricePerMillion(): number {
  const raw = process.env.MAX_PRICE_PER_M_TOKENS?.trim();
  if (!raw) return DEFAULT_MAX_PRICE;
  const price = Number(raw);
  if (!Number.isFinite(price) || price < 0) return DEFAULT_MAX_PRICE;
  return price;
}

function fallbackCatalog(): Catalog {
  const models = MODELS.map((model) => ({
    id: model.id,
    name: model.name,
    promptPricePerM: null,
    completionPricePerM: null,
    contextLength: null,
  }));
  return { models, defaultModelId: pickDefault(models) };
}

function pickDefault(models: ListedModel[]): string | null {
  const preferred = process.env.OPENROUTER_MODEL?.trim();
  if (preferred && models.some((model) => model.id === preferred)) return preferred;
  return models[0]?.id ?? null;
}

// OpenRouter prices are USD per token. A negative value is a sentinel, not a price.
function pricePerMillion(value: unknown): number | null {
  const perToken =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  if (!Number.isFinite(perToken) || perToken < 0) return null;
  return Math.round(perToken * 1_000_000 * 1e6) / 1e6;
}

function toListedModel(value: unknown, maxPrice: number): ListedModel | null {
  if (!value || typeof value !== "object") return null;
  const model = value as {
    id?: unknown;
    name?: unknown;
    context_length?: unknown;
    pricing?: { prompt?: unknown; completion?: unknown };
    supported_parameters?: unknown;
  };
  if (typeof model.id !== "string" || typeof model.name !== "string") return null;
  if (
    model.id.startsWith("openrouter/") ||
    model.id.startsWith("~") ||
    model.id.includes(":batch")
  ) {
    return null;
  }
  if (
    !Array.isArray(model.supported_parameters) ||
    !model.supported_parameters.includes("tools")
  ) {
    return null;
  }

  const promptPricePerM = pricePerMillion(model.pricing?.prompt);
  const completionPricePerM = pricePerMillion(model.pricing?.completion);
  if (promptPricePerM === null || completionPricePerM === null) return null;
  if (promptPricePerM > maxPrice || completionPricePerM > maxPrice) return null;

  return {
    id: model.id,
    name: model.name,
    promptPricePerM,
    completionPricePerM,
    contextLength:
      typeof model.context_length === "number" ? model.context_length : null,
  };
}

async function fetchOpenRouterModels(): Promise<ListedModel[]> {
  const headers: Record<string, string> = {};
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const entries: unknown[] = [];
  let url: string | null = "https://openrouter.ai/api/v1/models";
  for (let page = 0; url && page < 20; page += 1) {
    const response = await fetch(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new Error(`OpenRouter models request failed (${response.status}).`);
    }

    const body = (await response.json()) as {
      data?: unknown;
      links?: { next?: unknown };
    };
    if (!Array.isArray(body.data)) {
      throw new Error("OpenRouter models response had no data array.");
    }
    entries.push(...body.data);
    const next = body.links?.next;
    url = typeof next === "string" && next.length > 0 ? new URL(next, url).href : null;
  }

  const maxPrice = maxPricePerMillion();
  const models = entries.flatMap((entry) => {
    const model = toListedModel(entry, maxPrice);
    return model ? [model] : [];
  });
  models.sort(
    (a, b) =>
      (a.promptPricePerM ?? 0) - (b.promptPricePerM ?? 0) ||
      (a.completionPricePerM ?? 0) - (b.completionPricePerM ?? 0) ||
      a.name.localeCompare(b.name),
  );
  return models;
}

async function loadCatalog(): Promise<Catalog> {
  try {
    const models = await fetchOpenRouterModels();
    const catalog = { models, defaultModelId: pickDefault(models) };
    cache = { expiresAt: Date.now() + CACHE_MS, catalog };
    return catalog;
  } catch (error) {
    console.error("[models] OpenRouter catalog failed, using lib/models.ts", error);
    return fallbackCatalog();
  }
}

export async function getCatalog(): Promise<Catalog> {
  if (cache && cache.expiresAt > Date.now()) return cache.catalog;
  if (!pending) {
    pending = loadCatalog().finally(() => {
      pending = null;
    });
  }
  return pending;
}

export async function isAllowedModel(id: string): Promise<boolean> {
  const { models } = await getCatalog();
  return models.some((model) => model.id === id);
}
