import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { RunnableConfig } from "@langchain/core/runnables";
import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import { createDeepAgent, registerHarnessProfile } from "deepagents";
import { tavily } from "@tavily/core";
import { createMiddleware, todoListMiddleware, tool } from "langchain";
import { z } from "zod";
import { isAllowedModel } from "@/lib/models";

export const SEARCH_BUDGET_MESSAGE =
  "Search budget used up. Write your answer now with what you have.";

export const FETCH_BUDGET_MESSAGE =
  "Fetch budget used up. Write your answer now with what you have.";

const RESEARCHER_MODEL_CALLS = 5;
const RESEARCHER_MAX_TOKENS = 1000;
const RESULT_LIMIT = 3;
const SNIPPET_CHARS = 400;
const PAGE_CHARS = 3000;
const RESULT_WORDS = 150;

export type SearchBudget = {
  turnSearches: number;
  byResearcher: Map<string, number>;
  turnWarned: boolean;
  researcherWarned: Set<string>;
  spawned: number;
  fetchesByResearcher: Map<string, number>;
  fetchWarned: Set<string>;
};

export function createSearchBudget(): SearchBudget {
  return {
    turnSearches: 0,
    byResearcher: new Map(),
    turnWarned: false,
    researcherWarned: new Set(),
    spawned: 0,
    fetchesByResearcher: new Map(),
    fetchWarned: new Set(),
  };
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function budgetFrom(config: RunnableConfig | undefined): SearchBudget | undefined {
  const budget = config?.configurable?.searchBudget;
  if (!budget || typeof budget !== "object") return undefined;
  return budget as SearchBudget;
}

function researcherIdFrom(config: RunnableConfig | undefined): string | undefined {
  const id = config?.metadata?.lc_subagent_tool_call_id;
  return typeof id === "string" && id !== "" ? id : undefined;
}

// Returns the budget message when this call is not allowed. Otherwise
// reserves the slot before any network call. The budget object is created
// per request, so counts do not carry into the next message.
function reserveSearch(config: RunnableConfig | undefined): string | undefined {
  const budget = budgetFrom(config);
  if (!budget) return undefined;

  const perResearcher = envInt("MAX_SEARCHES_PER_RESEARCHER", 3);
  const ceiling = envInt("MAX_SEARCHES_PER_TURN", 15);
  // Two searches for the orchestrator, plus each researcher's own budget.
  // MAX_SEARCHES_PER_TURN is only the absolute ceiling.
  const perTurn = Math.min(ceiling, budget.spawned * perResearcher + 2);
  const researcherId = researcherIdFrom(config);

  if (researcherId) {
    const used = budget.byResearcher.get(researcherId) ?? 0;
    if (used >= perResearcher) {
      if (!budget.researcherWarned.has(researcherId)) {
        budget.researcherWarned.add(researcherId);
        console.warn(
          `[chat] WARN search budget hit: researcher reached ${perResearcher} searches`,
        );
      }
      return SEARCH_BUDGET_MESSAGE;
    }
  }

  if (budget.turnSearches >= perTurn) {
    if (!budget.turnWarned) {
      budget.turnWarned = true;
      console.warn(`[chat] WARN search budget hit: turn reached ${perTurn} searches`);
    }
    return SEARCH_BUDGET_MESSAGE;
  }

  budget.turnSearches += 1;
  if (researcherId) {
    budget.byResearcher.set(researcherId, (budget.byResearcher.get(researcherId) ?? 0) + 1);
  }
  return undefined;
}

function reserveFetch(config: RunnableConfig | undefined): string | undefined {
  const budget = budgetFrom(config);
  if (!budget) return undefined;

  const cap = envInt("MAX_FETCHES_PER_RESEARCHER", 2);
  const researcherId = researcherIdFrom(config) ?? "";
  const used = budget.fetchesByResearcher.get(researcherId) ?? 0;
  if (used >= cap) {
    if (!budget.fetchWarned.has(researcherId)) {
      budget.fetchWarned.add(researcherId);
      console.warn(`[chat] WARN fetch budget hit: researcher reached ${cap} fetches`);
    }
    return FETCH_BUDGET_MESSAGE;
  }

  budget.fetchesByResearcher.set(researcherId, used + 1);
  return undefined;
}

function readPrompt(name: string): string {
  return readFileSync(join(process.cwd(), "lib/prompts", name), "utf8").trim();
}

const getCurrentTime = tool(
  ({ timezone }) => {
    try {
      const time = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        timeZoneName: "short",
      }).format(new Date());
      return time;
    } catch {
      return `Invalid timezone "${timezone}". Use an IANA name such as Asia/Kolkata.`;
    }
  },
  {
    name: "get_current_time",
    description:
      "Get the current date and time in a timezone. Use this when the user asks what time it is, today's date, or the time in a place. The timezone must be an IANA name, for example Asia/Kolkata or America/New_York.",
    schema: z.object({
      timezone: z
        .string()
        .describe("IANA timezone name, for example Asia/Kolkata"),
    }),
  },
);

const webSearch = tool(
  async ({ query, recency }, config: RunnableConfig) => {
    const apiKey = process.env.TAVILY_API_KEY?.trim();
    if (!apiKey) return "Set TAVILY_API_KEY in .env.";

    const blocked = reserveSearch(config);
    if (blocked) return blocked;

    try {
      const response = await tavily({ apiKey }).search(query, {
        maxResults: RESULT_LIMIT,
        searchDepth: "basic",
        chunksPerSource: 1,
        includeAnswer: false,
        includeRawContent: false,
        includePublishedDate: true,
        topic: recency === "news" ? "news" : "general",
      });
      const results = response.results.slice(0, RESULT_LIMIT).map((item) => {
        const result: {
          title: string;
          url: string;
          content: string;
          publishedDate?: string;
        } = {
          title: item.title,
          url: item.url,
          content: item.content.replace(/\s+/g, " ").trim().slice(0, SNIPPET_CHARS),
        };
        if (item.publishedDate) result.publishedDate = item.publishedDate;
        return result;
      });
      if (results.length === 0) return "No results.";
      return JSON.stringify(results);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Search failed.";
      return `Web search failed: ${message}`;
    }
  },
  {
    name: "web_search",
    description:
      "Search the web. Use this for current events, recent facts, or anything you are unsure about. Set recency to news for recent news, or general otherwise. Returns at most 3 results, each with a title, url, a short snippet, and a published date when one is available.",
    schema: z.object({
      query: z.string().describe("Search query"),
      recency: z
        .enum(["news", "general"])
        .optional()
        .describe("news for recent news, general for everything else. Defaults to general."),
    }),
  },
);

const fetchPage = tool(
  async ({ url }, config: RunnableConfig) => {
    const apiKey = process.env.TAVILY_API_KEY?.trim();
    if (!apiKey) return "Set TAVILY_API_KEY in .env.";

    const blocked = reserveFetch(config);
    if (blocked) return blocked;

    try {
      // basic extract: plain text in rawContent. Docs: extract(urls, { extractDepth, format }).
      const response = await tavily({ apiKey }).extract([url], {
        extractDepth: "basic",
        format: "text",
        includeImages: false,
      });
      const page = response.results[0]?.rawContent?.trim() ?? "";
      if (page) return page.slice(0, PAGE_CHARS);
      const failed = response.failedResults[0];
      if (failed) return `Could not fetch ${failed.url}: ${failed.error}`;
      return "No page text.";
    } catch (error) {
      const message = error instanceof Error ? error.message : "Fetch failed.";
      return `Page fetch failed: ${message}`;
    }
  },
  {
    name: "fetch_page",
    description:
      "Fetch the main text of one web page. Use this to verify a URL found by web_search, especially an official page. Returns the page text, trimmed.",
    schema: z.object({
      url: z.string().describe("Page URL to read"),
    }),
  },
);

// Filesystem tools are built in. `delete` is in this version of deepagents
// even though older docs omit it. `task` stays visible so the orchestrator
// can spawn the researcher. The general-purpose subagent stays disabled.
const HIDDEN_TOOLS = [
  "ls",
  "read_file",
  "write_file",
  "edit_file",
  "delete",
  "glob",
  "grep",
  "execute",
];

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

let profileReady = false;

function ensureProfile() {
  if (profileReady) return;
  // ChatOpenAI reports its provider as "openai", so the profile key is
  // "openai" even though requests go to OpenRouter.
  registerHarnessProfile("openai", {
    excludedTools: HIDDEN_TOOLS,
    generalPurposeSubagent: { enabled: false },
  });
  profileReady = true;
}

function createModel(modelId: string, maxTokens?: number) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Set OPENROUTER_API_KEY in .env.local.");
  }

  return new ChatOpenAI({
    model: modelId,
    apiKey,
    useResponsesApi: false,
    streamUsage: true,
    ...(maxTokens ? { maxTokens } : {}),
    configuration: {
      baseURL: OPENROUTER_BASE_URL,
      defaultHeaders: {
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Agent Chat",
        "X-OpenRouter-Title": "Agent Chat",
      },
    },
  });
}

const USER_TIMEZONE = "Asia/Kolkata";

function todayInUserTimezone(): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: USER_TIMEZONE,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());
}

function withToday(prompt: string): string {
  return `${prompt}\n\nToday's date is ${todayInUserTimezone()} (${USER_TIMEZONE}).`;
}

export function subagentModelId(orchestratorModelId: string): string {
  const configured = process.env.SUBAGENT_MODEL?.trim();
  return configured || orchestratorModelId;
}

function messageText(message: { content: unknown; text?: string }): string {
  if (typeof message.content === "string") return message.content.trim();
  if (typeof message.text === "string") return message.text.trim();
  if (!Array.isArray(message.content)) return "";
  return message.content
    .map((block) => {
      if (!block || typeof block !== "object" || !("text" in block)) return "";
      return typeof block.text === "string" ? block.text : "";
    })
    .join("")
    .trim();
}

function clipWords(text: string, maxWords: number): string {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return words.slice(0, maxWords).join(" ");
}

// Keeps STATUS, CRITERIA MET, and SOURCES. Only the RESULT body is shortened.
function trimResearcherResult(text: string): string {
  const match = text.match(/(^|\n)(RESULT:[ \t]*)([\s\S]*?)(?=\n(?:STATUS|CRITERIA MET|SOURCES):|$)/i);
  if (!match || match.index === undefined) return text;
  const body = match[3];
  const words = body.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length <= RESULT_WORDS) return text;
  const start = match.index + match[1].length + match[2].length;
  const end = start + body.length;
  const suffix = text.slice(end);
  const gap = suffix.startsWith("\n") ? "" : "\n";
  return `${text.slice(0, start)}${words.slice(0, RESULT_WORDS).join(" ")}${gap}${suffix}`;
}

function notesFromSearch(text: string): { notes: string[]; urls: string[] } {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) return { notes: [], urls: [] };
    const notes: string[] = [];
    const urls: string[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const record = item as { title?: unknown; url?: unknown; content?: unknown };
      const title = typeof record.title === "string" ? record.title.trim() : "";
      const url = typeof record.url === "string" ? record.url.trim() : "";
      const snippet = typeof record.content === "string" ? clipWords(record.content, 20) : "";
      if (url) urls.push(url);
      const line = [title, snippet].filter(Boolean).join(": ");
      if (line) notes.push(line);
    }
    return { notes, urls };
  } catch {
    const urls = text.match(/https?:\/\/[^\s)>\]]+/g) ?? [];
    return { notes: [], urls };
  }
}

function findingsSoFar(messages: unknown[]): string {
  const notes: string[] = [];
  const urls: string[] = [];
  for (const message of messages) {
    if (!ToolMessage.isInstance(message) || message.name !== "web_search") continue;
    const text = messageText(message);
    if (!text || text === SEARCH_BUDGET_MESSAGE) continue;
    const parsed = notesFromSearch(text);
    notes.push(...parsed.notes);
    urls.push(...parsed.urls);
  }

  let answer = "";
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (!AIMessage.isInstance(message)) continue;
    if ((message.tool_calls?.length ?? 0) > 0) continue;
    const text = messageText(message);
    if (!text || text.startsWith("Model call limits exceeded") || text.startsWith("[") || text.startsWith("{")) {
      continue;
    }
    answer = text;
    break;
  }

  for (const url of answer.match(/https?:\/\/[^\s)>\]]+/g) ?? []) urls.push(url);
  const result = clipWords(answer || notes.join(" "), 150) || "No confirmed findings yet.";
  const sources = [...new Set(urls)];
  return [
    "STATUS: partial",
    `RESULT: ${result}`,
    "CRITERIA MET: stopped at the model-call limit before the brief was finished",
    "SOURCES:",
    sources.length > 0 ? sources.join("\n") : "(none)",
  ].join("\n");
}

// Stops the researcher after RESEARCHER_MODEL_CALLS model calls and hands
// back the notes already gathered. The built-in limit replaces that with an
// error string, which the orchestrator would treat as the result.
const researcherStepLimit = createMiddleware({
  name: "ResearcherStepLimit",
  stateSchema: z.object({
    researcherModelCalls: z.number().default(0),
  }),
  beforeModel: {
    canJumpTo: ["end"],
    hook: (state) => {
      if (state.researcherModelCalls < RESEARCHER_MODEL_CALLS) return;
      console.warn(
        `[chat] WARN step budget hit: researcher reached ${RESEARCHER_MODEL_CALLS} model calls`,
      );
      return {
        jumpTo: "end" as const,
        messages: [new AIMessage(findingsSoFar(state.messages))],
      };
    },
  },
  afterModel: (state) => {
    const update: { researcherModelCalls: number; messages?: AIMessage[] } = {
      researcherModelCalls: state.researcherModelCalls + 1,
    };
    const last = state.messages.at(-1);
    if (AIMessage.isInstance(last) && (last.tool_calls?.length ?? 0) === 0) {
      const text = messageText(last);
      const trimmed = trimResearcherResult(text);
      if (trimmed !== text) {
        update.messages = [new AIMessage({ content: trimmed, id: last.id })];
      }
    }
    return update;
  },
  afterAgent: () => ({ researcherModelCalls: 0 }),
});

const agents = new Map<string, ReturnType<typeof createDeepAgent>>();

export async function getAgent(modelId: string) {
  const today = todayInUserTimezone();
  const researcherModel = subagentModelId(modelId);
  const cacheKey = `${modelId}:${researcherModel}:${today}`;
  const existing = agents.get(cacheKey);
  if (existing) return existing;

  if (!(await isAllowedModel(modelId))) {
    throw new Error("That model is not allowed.");
  }

  ensureProfile();
  const agent = createDeepAgent({
    model: createModel(modelId),
    tools: [getCurrentTime, webSearch],
    // Parent only. A researcher does not get this tool.
    middleware: [todoListMiddleware()],
    systemPrompt: withToday(readPrompt("orchestrator.md")),
    subagents: [
      {
        name: "researcher",
        description:
          "Researches one focused question using web search and returns a short, sourced summary. Use for independent research subtasks.",
        tools: [webSearch, fetchPage],
        model: createModel(researcherModel, RESEARCHER_MAX_TOKENS),
        systemPrompt: withToday(readPrompt("researcher.md")),
        mode: "isolated",
        middleware: [researcherStepLimit],
      },
    ],
  });
  agents.set(cacheKey, agent);
  return agent;
}
