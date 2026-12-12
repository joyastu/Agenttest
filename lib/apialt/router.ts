import type { StructuredToolInterface } from "@langchain/core/tools";
import type { RunnableConfig } from "@langchain/core/runnables";
import { tool } from "langchain";
import { toolInputSchemas } from "@/lib/tools/schemas";
import { remainingToolCallsNote, reserveDataCall, TOOL_BUDGET_MESSAGE } from "@/lib/agent";
import { runApiAlt, type DataBudget } from "@/lib/apialt";
import { runApify } from "@/lib/apify";
import { apiAltCatalog, apiAltMethod } from "@/lib/apialt/catalog";
import { exampleCall, methodSchemaSummary, validateMethodParams } from "@/lib/tools/contract";
import { organizationContext } from "@/lib/entities";
import { storeToolResult } from "@/lib/tool-results";

export const NOT_ALLOWED = "not allowed";

function categoriesFrom(config: RunnableConfig | undefined): string[] {
  const raw = config?.configurable?.dataCategories;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string" && item !== "");
}

function budgetFrom(config: RunnableConfig | undefined): DataBudget | undefined {
  const budget = config?.configurable?.dataBudget;
  if (!budget || typeof budget !== "object") return undefined;
  return budget as DataBudget;
}

function allowedRead(api: string, categories: string[]) {
  const method = apiAltMethod(api);
  if (!method || method.access !== "read") return undefined;
  if (!categories.includes(method.category)) return undefined;
  return method;
}

function finish(config: RunnableConfig | undefined, text: string): string {
  if (text === TOOL_BUDGET_MESSAGE || text === NOT_ALLOWED) return text;
  return `${text}${remainingToolCallsNote(config)}`;
}

export async function runReadMethod(
  config: RunnableConfig | undefined,
  toolName: string,
  api: string,
  params: Record<string, unknown>,
  options?: { reserve?: boolean },
): Promise<string> {
  const method = allowedRead(api, categoriesFrom(config));
  if (!method) return NOT_ALLOWED;
  const userId = typeof config?.configurable?.userId === "string" ? config.configurable.userId : "";
  const prepared = validateMethodParams(method, params, await organizationContext(userId));
  if ("error" in prepared) return JSON.stringify(prepared);
  params = prepared.params;
  if (options?.reserve !== false) {
    const blocked = reserveDataCall(config);
    if (blocked) return blocked;
  }
  const budget = budgetFrom(config);
  const result =
    method.provider === "apify"
      ? await runApify(api, params, budget)
      : await runApiAlt(api, params, { budget });
  const receipt = await storeToolResult(config, toolName, { api, params }, result.data, result.cached);
  try {
    const parsed = JSON.parse(receipt) as Record<string, unknown>;
    parsed.costUsd = result.cached ? 0 : result.costUsd;
    return JSON.stringify(parsed);
  } catch {
    return receipt;
  }
}

function score(method: { id: string; category: string; description: string }, query: string): number {
  const words = query.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean);
  const haystack = `${method.id} ${method.category} ${method.description}`.toLowerCase();
  return words.reduce((total, word) => total + (haystack.includes(word) ? 1 : 0), 0);
}

export function routerTools(): StructuredToolInterface[] {
  const search = tool(
    async ({ query, category }, config) => {
      const allowed = categoriesFrom(config);
      const wanted = typeof category === "string" ? category.trim().toLowerCase() : "";
      if (wanted && !allowed.includes(wanted)) return "[]";
      const pool = apiAltCatalog
        .filter((method) => method.access === "read" && allowed.includes(method.category))
        .filter((method) => !wanted || method.category === wanted)
        .map((method) => ({ method, score: score(method, query) }));
      const ranked = pool.filter((item) => item.score > 0);
      const matches = (ranked.length > 0 ? ranked : wanted ? pool : [])
        .sort((left, right) => right.score - left.score || left.method.id.localeCompare(right.method.id))
        .slice(0, 8)
        .map((item) => ({
          id: item.method.id,
          description: item.method.description,
          schema: methodSchemaSummary(item.method),
          example: { api: item.method.id, params: exampleCall(item.method) },
          costUsd: item.method.costUsd,
        }));
      return JSON.stringify(matches);
    },
    {
      name: "data_catalog_search",
      description:
        "Find read methods this agent may call. Returns up to 8 matches with id, description, schema, one example call, and costUsd. Optional category limits the search.",
      schema: toolInputSchemas.data_catalog_search,
    },
  );

  const run = tool(
    async ({ api, params }, config) => {
      try {
        return finish(config, await runReadMethod(config, "data_run", api, params ?? {}));
      } catch (error) {
        const message = error instanceof Error && error.message ? error.message : "ApiAlt request failed.";
        return finish(config, JSON.stringify({ success: false, error: message }));
      }
    },
    {
      name: "data_run",
      description:
        "Run one read method from data_catalog_search. api is the method id. params must match that method's schema. A mismatch returns INVALID_PARAMS and does not call the provider. Returns a receipt. Anything that is not an allowed read method returns not allowed.",
      schema: toolInputSchemas.data_run,
    },
  );

  return [search, run];
}
