import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { RunnableConfig } from "@langchain/core/runnables";
import type { StructuredTool, StructuredToolInterface } from "@langchain/core/tools";
import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import { graphCheckpointer } from "@/lib/checkpointer";
import { createDeepAgent, registerHarnessProfile } from "deepagents";
import { tavily } from "@tavily/core";
import { createMiddleware, todoListMiddleware, tool } from "langchain";
import { z } from "zod";
import { appUrl } from "@/lib/app-url";
import { isAllowedModel } from "@/lib/models";
import { answerGuardMiddleware } from "@/lib/answer-guard";
import { evalMeterMiddleware } from "@/lib/eval-meter";
import { SUBAGENT_MAX_TOKENS } from "@/lib/runtime-config";
import { briefProblems } from "@/lib/reports";
import { clearResultsMiddleware } from "@/lib/clear-results";
import { subagentReportMiddleware, taskScopeMiddleware } from "@/lib/subagent-report";
import { storeToolResult } from "@/lib/tool-results";
import { reportTools } from "@/lib/tools/report";
import { toolInputSchemas } from "@/lib/tools/schemas";

export const TOOL_BUDGET_MESSAGE =
  "Tool budget used up. Write your answer now with what you have.";

export const SEARCH_BUDGET_MESSAGE = TOOL_BUDGET_MESSAGE;

export const FETCH_BUDGET_MESSAGE = TOOL_BUDGET_MESSAGE;

const TOOL_CALLS_LEFT_NOTE =
  "\n\n2 tool calls left — prioritize the most authoritative source.";

const RESEARCHER_MODEL_CALLS = 5;
const RESULT_LIMIT = 3;

export type SearchBudget = {
  turnSearches: number;
  byResearcher: Map<string, number>;
  turnWarned: boolean;
  researcherWarned: Set<string>;
  spawned: number;
  maxSearches: number;
  maxSubagents: number;
  maxToolCallsPerResearcher: number;
  blockedResearchers: Set<string>;
  pages: Map<string, string>;
};

export function createSearchBudget(caps?: {
  maxSearches?: number;
  maxSubagents?: number;
  maxToolCallsPerResearcher?: number;
}): SearchBudget {
  return {
    turnSearches: 0,
    byResearcher: new Map(),
    turnWarned: false,
    researcherWarned: new Set(),
    spawned: 0,
    maxSearches: caps?.maxSearches ?? envInt("MAX_SEARCHES_PER_TURN", 15),
    maxSubagents: caps?.maxSubagents ?? 3,
    maxToolCallsPerResearcher:
      caps?.maxToolCallsPerResearcher ?? envInt("MAX_TOOL_CALLS_PER_RESEARCHER", 6),
    blockedResearchers: new Set(),
    pages: new Map(),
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
function researcherCap(budget: SearchBudget): number {
  return budget.maxToolCallsPerResearcher;
}

function warnResearcher(budget: SearchBudget, researcherId: string) {
  if (budget.researcherWarned.has(researcherId)) return;
  budget.researcherWarned.add(researcherId);
  console.warn(
    `[chat] WARN tool budget hit: researcher reached ${researcherCap(budget)} tool calls`,
  );
}

function reserveResearcherCall(config: RunnableConfig | undefined): string | undefined {
  const budget = budgetFrom(config);
  const researcherId = researcherIdFrom(config);
  if (!budget || !researcherId) return undefined;

  if (budget.blockedResearchers.has(researcherId)) return TOOL_BUDGET_MESSAGE;

  const used = budget.byResearcher.get(researcherId) ?? 0;
  if (used >= researcherCap(budget)) {
    warnResearcher(budget, researcherId);
    return TOOL_BUDGET_MESSAGE;
  }

  budget.byResearcher.set(researcherId, used + 1);
  return undefined;
}

export function reserveDataCall(config: RunnableConfig | undefined): string | undefined {
  return reserveResearcherCall(config);
}

export function remainingToolCallsNote(config: RunnableConfig | undefined): string {
  const budget = budgetFrom(config);
  const researcherId = researcherIdFrom(config);
  if (!budget || !researcherId) return "";
  const used = budget.byResearcher.get(researcherId) ?? 0;
  if (researcherCap(budget) - used !== 2) return "";
  return TOOL_CALLS_LEFT_NOTE;
}

function withRemainingNote(config: RunnableConfig | undefined, text: string): string {
  if (text === TOOL_BUDGET_MESSAGE) return text;
  return `${text}${remainingToolCallsNote(config)}`;
}

function researcherWouldBlock(config: RunnableConfig | undefined): string | undefined {
  const budget = budgetFrom(config);
  const researcherId = researcherIdFrom(config);
  if (!budget || !researcherId) return undefined;
  if (budget.blockedResearchers.has(researcherId)) return TOOL_BUDGET_MESSAGE;
  const used = budget.byResearcher.get(researcherId) ?? 0;
  if (used >= researcherCap(budget)) {
    warnResearcher(budget, researcherId);
    return TOOL_BUDGET_MESSAGE;
  }
  return undefined;
}

function reserveSearch(config: RunnableConfig | undefined): string | undefined {
  const budget = budgetFrom(config);
  if (!budget) return undefined;

  // Two searches for the orchestrator, plus each researcher's tool-call budget.
  // budget.maxSearches is the turn ceiling, from the agent config or MAX_SEARCHES_PER_TURN.
  const perTurn = Math.min(budget.maxSearches, budget.spawned * researcherCap(budget) + 2);
  const researcherBlocked = researcherWouldBlock(config);
  if (researcherBlocked) return researcherBlocked;

  if (budget.turnSearches >= perTurn) {
    if (!budget.turnWarned) {
      budget.turnWarned = true;
      console.warn(`[chat] WARN search budget hit: turn reached ${perTurn} searches`);
    }
    return TOOL_BUDGET_MESSAGE;
  }

  const reserved = reserveResearcherCall(config);
  if (reserved) return reserved;
  budget.turnSearches += 1;
  return undefined;
}

function pageKey(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString();
  } catch {
    return url.trim();
  }
}

function reserveFetch(config: RunnableConfig | undefined): string | undefined {
  return reserveResearcherCall(config);
}

function readPrompt(name: string): string {
  return readFileSync(join(process.cwd(), "lib/prompts", name), "utf8").trim();
}

export const getCurrentTime = tool(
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
    schema: toolInputSchemas.get_current_time,
  },
);

export const webSearch = tool(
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
      return withRemainingNote(config, await storeToolResult(config, "web_search", { query, recency }, response));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Search failed.";
      return withRemainingNote(config, `Web search failed: ${message}`);
    }
  },
  {
    name: "web_search",
    description:
      "Search the web. Use this for current events, recent facts, or anything you are unsure about. Set recency to news for recent news, or general otherwise. Returns a receipt. Check the fields list, then use result_query or result_get to read the results.",
    schema: toolInputSchemas.web_search,
  },
);

function isLinkedInPage(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === "linkedin.com" || host.endsWith(".linkedin.com");
  } catch {
    return false;
  }
}

export const fetchPage = tool(
  async ({ url }, config: RunnableConfig) => {
    const apiKey = process.env.TAVILY_API_KEY?.trim();
    if (!apiKey) return "Set TAVILY_API_KEY in .env.";

    const budget = budgetFrom(config);
    const key = pageKey(url);
    const seen = budget?.pages.get(key);
    if (seen) return seen;
    const blocked = reserveFetch(config);
    if (blocked) return blocked;
    const dataBudget = config?.configurable?.dataBudget as { blocked?: boolean; blockError?: string } | undefined;
    if (dataBudget?.blocked && isLinkedInPage(url)) {
      const reason = dataBudget.blockError || "The data tool is unavailable.";
      return `${reason} Do not fetch linkedin.com. It returns a sign-in wall. Tell the user what failed.`;
    }

    try {
      // basic extract: plain text in rawContent. Docs: extract(urls, { extractDepth, format }).
      const response = await tavily({ apiKey }).extract([url], {
        extractDepth: "basic",
        format: "text",
        includeImages: false,
      });
      const receipt = await storeToolResult(config, "fetch_page", { url }, response);
      budget?.pages.set(key, receipt);
      return withRemainingNote(config, receipt);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Fetch failed.";
      const text = `Page fetch failed: ${message}`;
      budget?.pages.set(key, text);
      return withRemainingNote(config, text);
    }
  },
  {
    name: "fetch_page",
    description:
      "Read one web page once. If that page already contains the answer, do not fetch the same URL again.",
    schema: toolInputSchemas.fetch_page,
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
        "HTTP-Referer": appUrl(),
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

export type RuntimeSubagent = {
  name: string;
  description: string;
  instructions: string;
  tools: StructuredToolInterface[];
  model: string;
  maxModelCalls: number;
  approvalTools: string[];
};

export type AgentToolSetup = {
  userId: string;
  agentId: string;
  instructions: string;
  memoryBlock: string;
  tools: StructuredToolInterface[];
  subagents: RuntimeSubagent[];
  approvalTools: string[];
  connected: string[];
  missing: string[];
  notes: string[];
  entitiesBlock: string;
  maxSearches: number;
  maxSubagents: number;
};

const TODO_PROMPT = `## write_todos

Use write_todos for a multi-step task. Skip it for a single lookup.

Do not add a todo whose only job is to verify. Check results while you read them.

Call write_todos at most once per turn. When you finish, call it in the same message as the final answer and mark finished items completed there. Do not make another model call only to tick todos. That same message must contain the answer the user asked for.`;

function answerBody(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^(Goal|Done when):/i.test(line.trim()))
    .join("\n")
    .trim();
}

function taskBrief(args: unknown): string {
  let value = args;
  if (typeof value === "string") {
    const text = value.trim();
    try {
      value = JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }
  if (!value || typeof value !== "object") return "";
  const description = (value as { description?: unknown }).description;
  return typeof description === "string" ? description.trim() : "";
}

const taskBriefGuard = createMiddleware({
  name: "taskBriefGuard",
  wrapToolCall: (request, handler) => {
    if (request.toolCall.name !== "task") return handler(request);
    const brief = taskBrief(request.toolCall.args);
    const problem = briefProblems(brief);
    if (problem) {
      return new ToolMessage({
        content: problem,
        tool_call_id: request.toolCall.id ?? "",
        name: "task",
        status: "error",
      });
    }
    return handler(request);
  },
});

const sameStepTodos = createMiddleware({
  name: "sameStepTodos",
  beforeModel: {
    canJumpTo: ["end"],
    hook: (state) => {
      const messages = state.messages;
      const last = messages.at(-1);
      if (!ToolMessage.isInstance(last) || last.name !== "write_todos" || last.status === "error") return;
      const ai = [...messages].reverse().find((message) => AIMessage.isInstance(message));
      if (!ai?.tool_calls?.length || !ai.tool_calls.every((call) => call.name === "write_todos")) return;
      if (!answerBody(ai.text)) return;
      return { jumpTo: "end" as const };
    },
  },
});

type DeepAgent = ReturnType<typeof createDeepAgent>;

const agents = new Map<string, DeepAgent>();
const threadAgents = new Map<string, DeepAgent>();

export function rememberThread(threadId: string, agent: DeepAgent) {
  threadAgents.set(threadId, agent);
}

export function agentForThread(threadId: string): DeepAgent | undefined {
  return threadAgents.get(threadId);
}

export async function getAgent(modelId: string, setup: AgentToolSetup) {
  const today = todayInUserTimezone();
  const toolKey = [
    ...setup.tools.map((item) => item.name),
    ...setup.subagents.flatMap((item) => [item.name, ...item.tools.map((tool) => tool.name)]),
  ]
    .sort()
    .join(",");
  const promptKey = createHash("sha256")
    .update(
      `${readPrompt("orchestrator.md")}\n${readPrompt("researcher.md")}\n${setup.instructions}\n${setup.memoryBlock}\n${setup.entitiesBlock}\n${setup.notes.join("\n")}\n${setup.subagents.map((item) => item.instructions).join("\n")}`,
    )
    .digest("hex")
    .slice(0, 12);
  const cacheKey = `${setup.userId}:${setup.agentId}:${modelId}:${today}:${toolKey}:${promptKey}`;
  const existing = agents.get(cacheKey);
  if (existing) return existing;

  if (!(await isAllowedModel(modelId))) {
    throw new Error("That model is not allowed.");
  }

  ensureProfile();
  const apps =
    setup.connected.length > 0 || setup.missing.length > 0
      ? [
          `Connected apps: ${setup.connected.length > 0 ? setup.connected.join(", ") : "none"}.`,
          `Not connected: ${setup.missing.length > 0 ? setup.missing.join(", ") : "none"}.`,
          "If the user asks for an action in an app that is not connected, or a tool says the account is expired or disconnected, call connect_app with that toolkit slug and stop. Do not invent a connect link.",
        ].join("\n")
      : "";
  const precondition = setup.notes.filter(Boolean).join("\n");
  const limits = `Run limits: at most ${setup.maxSubagents} subagent${setup.maxSubagents === 1 ? "" : "s"} and ${setup.maxSearches} web searches.`;
  const allowedDecisions: Array<"approve" | "edit" | "reject"> = ["approve", "edit", "reject"];
  const interruptOn =
    setup.approvalTools.length > 0
      ? Object.fromEntries(setup.approvalTools.map((name) => [name, { allowedDecisions }]))
      : undefined;
  const subagents = setup.subagents.map((sub) => {
    const subApproval =
      sub.approvalTools.length > 0
        ? Object.fromEntries(sub.approvalTools.map((name) => [name, { allowedDecisions }]))
        : interruptOn
          ? {}
          : undefined;
    return {
      name: sub.name,
      description: sub.description,
      tools: [...(sub.tools as StructuredTool[]), ...(reportTools() as StructuredTool[])],
      model: createModel(sub.model, SUBAGENT_MAX_TOKENS),
      systemPrompt: withToday(
        [readPrompt("researcher.md"), sub.instructions, setup.entitiesBlock, precondition].filter(Boolean).join("\n\n"),
      ),
      mode: "isolated" as const,
      middleware: [
        evalMeterMiddleware(),
        clearResultsMiddleware(),
        subagentReportMiddleware(sub.maxModelCalls || RESEARCHER_MODEL_CALLS),
      ],
      ...(subApproval ? { interruptOn: subApproval } : {}),
    };
  });
  const agent = createDeepAgent({
    model: createModel(modelId),
    tools: setup.tools,
    middleware: [
      todoListMiddleware({
        systemPrompt: TODO_PROMPT,
        toolDescription: TODO_PROMPT,
      }),
      sameStepTodos,
      taskBriefGuard,
      taskScopeMiddleware(),
      clearResultsMiddleware(),
      answerGuardMiddleware(),
      evalMeterMiddleware(),
    ],
    systemPrompt: withToday(
      [readPrompt("orchestrator.md"), setup.instructions, setup.memoryBlock, setup.entitiesBlock, apps, precondition, limits]
        .filter(Boolean)
        .join("\n\n"),
    ),
    checkpointer: await graphCheckpointer(),
    ...(interruptOn ? { interruptOn } : {}),
    subagents,
  });
  agents.set(cacheKey, agent);
  return agent;
}
