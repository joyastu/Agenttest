import { Command } from "@langchain/langgraph";
import { AIMessageChunk, ToolMessage } from "langchain";
import { checkpointMessageCount, checkpointToolArgs, readApprovals, readDecisions } from "@/lib/approvals";
import {
  agentForThread,
  createSearchBudget,
  getAgent,
  rememberThread,
  subagentModelId,
  TOOL_BUDGET_MESSAGE,
} from "@/lib/agent";
import { ensureTemplates, getOwnedAgent } from "@/lib/agents";
import { createDataBudget, DATA_BUDGET_MESSAGE } from "@/lib/apialt";
import { composioErrorMessage, connectUrl, toolkitLabel } from "@/lib/composio";
import { linkedInAuthorFor } from "@/lib/linkedin/tools";
import { isAllowedModel } from "@/lib/models";
import { addUserMessage, getOwnedChat, latestAssistant, openAssistantMessage, recentModelMessages, saveAssistantMessage } from "@/lib/chats";
import { clearThread } from "@/lib/checkpointer";
import { knownEntitiesBlock } from "@/lib/entities";
import { costOf, entityTypesFor, needsApproval, toolSpec } from "@/lib/tools/registry";
import { beginTurnPhases, phaseSummary, setPhaseMode, timePhase } from "@/lib/phases";
import { beginRun, continueRun, finishRun, markRejected, type RunSnapshot } from "@/lib/runs";
import { createTurnRecord } from "@/lib/turn-record";
import { requireUser } from "@/lib/session";
import { memoryTools, preloadMemory } from "@/lib/tools/memory";
import { resolveTools } from "@/lib/tools/resolve";

const executedArgs = new Map<string, Array<{ name: string; args: Record<string, unknown> }>>();

function queueExecuted(threadId: string, name: string, args: Record<string, unknown>) {
  const queue = executedArgs.get(threadId) ?? [];
  queue.push({ name, args });
  executedArgs.set(threadId, queue);
}

function takeExecuted(threadId: string, toolName: string, streamed: Record<string, unknown>): Record<string, unknown> {
  if (Object.keys(streamed).length > 0) return streamed;
  const queue = executedArgs.get(threadId);
  if (!queue?.length) return streamed;
  const index = queue.findIndex((item) => item.name === toolName);
  if (index === -1) return streamed;
  const [item] = queue.splice(index, 1);
  if (queue.length === 0) executedArgs.delete(threadId);
  return item.args;
}

const AUTH_FAILURE = /no connected account|not connected|expired|revoked|reconnect|authentication failed|invalid_grant|unauthorized/i;

function clipLog(value: string, max = 500): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function readAgentId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!/^[a-z0-9]{8,40}$/i.test(value)) return undefined;
  return value;
}

function snapshot(turn: TurnUsage): RunSnapshot {
  return {
    calls: turn.calls,
    searches: turn.searches,
    fetches: turn.fetches,
    subagents: turn.subagents,
    inputTokens: turn.inputTokens,
    outputTokens: turn.outputTokens,
    orchestratorCostUsd: turn.orchestratorCostUsd,
    subagentCostUsd: turn.subagentCostUsd,
  };
}

function readChatId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(value)) return undefined;
  return value;
}

function toolkitOf(name: string): string | undefined {
  if (name.startsWith("GMAIL_")) return "GMAIL";
  if (name.startsWith("linkedin_")) return "LINKEDIN";
  return undefined;
}

function isAuthFailure(result: string): boolean {
  try {
    const parsed = JSON.parse(result) as { successful?: unknown; error?: unknown };
    if (parsed.successful === true) return false;
    const error = typeof parsed.error === "string" ? parsed.error : JSON.stringify(parsed.error ?? "");
    if (parsed.successful === false) return AUTH_FAILURE.test(error) || AUTH_FAILURE.test(result);
  } catch {
    // The tool result was not JSON.
  }
  return AUTH_FAILURE.test(result);
}

function parseConnect(result: string): { toolkit: string; app: string; url: string } | undefined {
  try {
    const parsed = JSON.parse(result) as { connect?: unknown; toolkit?: unknown; app?: unknown; url?: unknown };
    if (parsed.connect !== true) return undefined;
    if (typeof parsed.toolkit !== "string" || typeof parsed.app !== "string" || typeof parsed.url !== "string") {
      return undefined;
    }
    if (!parsed.url.startsWith("https://") && !parsed.url.startsWith("http://")) return undefined;
    return { toolkit: parsed.toolkit, app: parsed.app, url: parsed.url };
  } catch {
    return undefined;
  }
}

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as { role?: unknown; content?: unknown };
  return (
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string"
  );
}

type StreamMessage = AIMessageChunk | ToolMessage;

function asStreamMessage(value: unknown): StreamMessage | undefined {
  if (AIMessageChunk.isInstance(value)) return value;
  if (ToolMessage.isInstance(value)) return value;
  return undefined;
}

function readStreamPart(event: unknown): {
  namespace: string[];
  message: StreamMessage | undefined;
  metadata: Record<string, unknown>;
} {
  if (!Array.isArray(event) || event.length < 2) {
    return { namespace: [], message: undefined, metadata: {} };
  }

  const [first, second] = event;

  // subgraphs: true yields [namespace, [message, metadata]]
  if (
    Array.isArray(first) &&
    first.every((part) => typeof part === "string")
  ) {
    const message = Array.isArray(second) ? second[0] : second;
    const metadata = Array.isArray(second) ? second[1] : undefined;
    return {
      namespace: first,
      message: asStreamMessage(message),
      metadata: asMetadata(metadata),
    };
  }

  return { namespace: [], message: asStreamMessage(first), metadata: {} };
}

function asMetadata(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

// One researcher is one task-tool id. A subgraph also streams under a
// checkpoint namespace id, which is a different string. Alias those to the
// task id so this request does not count the same researcher twice, and so
// the next request still starts at researcher #1.
function researcherIdFor(
  namespace: string[],
  metadata: Record<string, unknown>,
  alias: Map<string, string>,
): string | undefined {
  const stamped =
    typeof metadata.lc_subagent_tool_call_id === "string" && metadata.lc_subagent_tool_call_id !== ""
      ? metadata.lc_subagent_tool_call_id
      : undefined;
  const nsIds = namespace
    .filter((part) => part.startsWith("tools:"))
    .map((part) => part.slice("tools:".length))
    .filter((id) => id !== "");

  if (stamped) {
    for (const id of nsIds) alias.set(id, stamped);
    return stamped;
  }

  for (const id of nsIds) {
    const mapped = alias.get(id);
    if (mapped) return mapped;
  }

  if (metadata.lc_agent_name !== "researcher") return undefined;
  return nsIds[0];
}

function readUsage(message: AIMessageChunk): {
  input: number;
  output: number;
  cost: number | null;
} | null {
  const rawUsage = message.response_metadata?.usage as
    | { cost?: unknown }
    | undefined;
  const cost = typeof rawUsage?.cost === "number" ? rawUsage.cost : null;

  const usage = message.usage_metadata;
  if (
    usage &&
    (typeof usage.input_tokens === "number" ||
      typeof usage.output_tokens === "number")
  ) {
    return {
      input: usage.input_tokens ?? 0,
      output: usage.output_tokens ?? 0,
      cost,
    };
  }

  const tokenUsage = message.response_metadata?.tokenUsage as
    | { promptTokens?: number; completionTokens?: number }
    | undefined;

  if (
    tokenUsage &&
    (typeof tokenUsage.promptTokens === "number" ||
      typeof tokenUsage.completionTokens === "number")
  ) {
    return {
      input: tokenUsage.promptTokens ?? 0,
      output: tokenUsage.completionTokens ?? 0,
      cost,
    };
  }

  return null;
}

type TurnUsage = {
  calls: number;
  searches: number;
  fetches: number;
  subagents: number;
  inputTokens: number;
  outputTokens: number;
  orchestratorCostUsd: number;
  subagentCostUsd: number;
  orchestratorSawUsage: boolean;
  subagentSawUsage: boolean;
  orchestratorMissingCost: boolean;
  subagentMissingCost: boolean;
};

function roundUsd(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function formatUsd(value: number): string {
  return roundUsd(value).toFixed(6);
}

function logModelCall(
  who: string,
  modelId: string,
  call: number,
  usage: { input: number; output: number; cost: number | null },
  text: string,
  toolCalls: boolean,
) {
  const cost = usage.cost === null ? "unavailable" : formatUsd(usage.cost);
  const preview = JSON.stringify(text.slice(0, 200));
  console.log(
    `[chat] who=${who} model=${modelId} call=${call} input_tokens=${usage.input} output_tokens=${usage.output} cost_usd=${cost} tool_calls=${toolCalls} text=${preview}`,
  );
}

function emptyTurn(): TurnUsage {
  return {
    calls: 0,
    searches: 0,
    fetches: 0,
    subagents: 0,
    inputTokens: 0,
    outputTokens: 0,
    orchestratorCostUsd: 0,
    subagentCostUsd: 0,
    orchestratorSawUsage: false,
    subagentSawUsage: false,
    orchestratorMissingCost: false,
    subagentMissingCost: false,
  };
}

function costLabel(sawUsage: boolean, missingCost: boolean, costUsd: number): string {
  if (!sawUsage) return formatUsd(0);
  return missingCost ? "unavailable" : formatUsd(costUsd);
}

function logTotal(modelId: string, turn: TurnUsage, spend?: { search: number; data: number; image: number }) {
  const totalTokens = turn.inputTokens + turn.outputTokens;
  const sawUsage = turn.orchestratorSawUsage || turn.subagentSawUsage;
  const input = sawUsage ? String(turn.inputTokens) : "unavailable";
  const output = sawUsage ? String(turn.outputTokens) : "unavailable";
  const total = sawUsage ? String(totalTokens) : "unavailable";
  const orchestratorCost = costLabel(
    turn.orchestratorSawUsage,
    turn.orchestratorMissingCost,
    turn.orchestratorCostUsd,
  );
  const subagentCost = costLabel(
    turn.subagents > 0 && turn.subagentSawUsage,
    turn.subagentMissingCost,
    turn.subagentCostUsd,
  );
  const searchCost = formatUsd(spend?.search ?? 0);
  const dataCost = formatUsd(spend?.data ?? 0);
  const imageCost = formatUsd(spend?.image ?? 0);
  console.log(
    `[chat] TOTAL model=${modelId} calls=${turn.calls} subagents=${turn.subagents} searches=${turn.searches} input_tokens=${input} output_tokens=${output} total_tokens=${total} orchestrator_cost_usd=${orchestratorCost} subagent_cost_usd=${subagentCost} search_cost_usd=${searchCost} data_cost_usd=${dataCost} image_cost_usd=${imageCost}`,
  );
}

type PendingCall = {
  id: string;
  name: string;
  args: string;
  emitted: boolean;
  announced: boolean;
  started: boolean;
  todosLogged: boolean;
};

type TodoItem = {
  content: string;
  status: "pending" | "in_progress" | "completed";
};

function absorbToolChunks(message: AIMessageChunk, pending: PendingCall[]) {
  for (const chunk of message.tool_call_chunks ?? []) {
    const index = chunk.index ?? 0;
    let current = pending[index];
    // A later model call reuses index 0. Start a new slot instead of
    // appending onto a call we already logged.
    const newCall =
      !current ||
      current.emitted ||
      (Boolean(chunk.id) && current.id !== "" && chunk.id !== current.id);
    if (newCall) {
      current = {
        id: "",
        name: "",
        args: "",
        emitted: false,
        announced: false,
        started: false,
        todosLogged: false,
      };
    }
    if (chunk.id) current.id = chunk.id;
    if (chunk.name) current.name += chunk.name;
    if (typeof chunk.args === "string") current.args += chunk.args;
    pending[index] = current;
  }
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw || "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // The model sent arguments that are not JSON. Log the raw text.
  }
  return raw ? { raw } : {};
}

function toolDetail(name: string, args: Record<string, unknown>): string | undefined {
  if (name === "web_search" && typeof args.query === "string") return args.query;
  if (name === "fetch_page" && typeof args.url === "string") return args.url;
  if (name === "get_current_time" && typeof args.timezone === "string") return args.timezone;
  if (name === "memory_write" || name === "output_save") {
    const label = typeof args.kind === "string" ? args.kind : typeof args.type === "string" ? args.type : name;
    const content = typeof args.content === "string" ? args.content.replace(/\s+/g, " ").trim() : "";
    if (!content) return label;
    return content.length > 80 ? `${label}: ${content.slice(0, 77)}…` : `${label}: ${content}`;
  }
  const first = Object.values(args).find((value) => typeof value === "string");
  return typeof first === "string" ? first : undefined;
}

const TOOL_CALLS_LEFT_NOTE = "\n\n2 tool calls left — prioritize the most authoritative source.";

function bareResult(result: string): string {
  return result.endsWith(TOOL_CALLS_LEFT_NOTE) ? result.slice(0, -TOOL_CALLS_LEFT_NOTE.length) : result;
}

function limitReached(result: string): boolean {
  const text = bareResult(result);
  return text === TOOL_BUDGET_MESSAGE || text.includes(TOOL_BUDGET_MESSAGE) || text.includes(DATA_BUDGET_MESSAGE);
}

function reportStatus(result: string): "done" | "partial" | "failed" | undefined {
  const text = bareResult(result);
  const legacy = text.match(/^STATUS:\s*(done|partial|failed)\b/im)?.[1]?.toLowerCase();
  if (legacy === "done" || legacy === "partial" || legacy === "failed") return legacy;
  try {
    const parsed = JSON.parse(text) as { status?: unknown };
    if (parsed.status === "done" || parsed.status === "partial" || parsed.status === "failed") return parsed.status;
  } catch {
    const matched = text.match(/"status"\s*:\s*"(done|partial|failed)"/);
    if (matched?.[1] === "done" || matched?.[1] === "partial" || matched?.[1] === "failed") return matched[1];
  }
  return undefined;
}

function receiptItemCount(result: string): number | null {
  try {
    const parsed = JSON.parse(bareResult(result)) as { result_id?: unknown; itemCount?: unknown };
    if (typeof parsed?.result_id === "string" && typeof parsed.itemCount === "number") return parsed.itemCount;
  } catch {
    // The tool result was not a receipt.
  }
  return null;
}

function toolOutcome(name: string, result: string): { result?: string; error?: string } {
  if (limitReached(result)) return { result: "limit reached" };
  const stored = receiptItemCount(result);
  if (stored !== null) return { result: `stored ${stored} ${stored === 1 ? "item" : "items"}` };
  const text = bareResult(result);
  if (name === "web_search") {
    if (text === "No results.") return { result: "No results" };
    if (text.startsWith("Web search failed") || text.startsWith("Set TAVILY_API_KEY")) {
      return { error: text };
    }
    try {
      const parsed = JSON.parse(text) as unknown;
      if (Array.isArray(parsed)) {
        const count = parsed.length;
        return { result: `${count} ${count === 1 ? "result" : "results"}` };
      }
    } catch {
      // The search result was not a JSON list.
    }
    return { result: "Done" };
  }
  if (name === "fetch_page") {
    if (text === "No page text.") return { result: "No page text" };
    if (
      text.startsWith("Could not fetch") ||
      text.startsWith("Page fetch failed") ||
      text.startsWith("Set TAVILY_API_KEY")
    ) {
      return { error: text };
    }
    return { result: "1 page" };
  }
  if (name === "get_current_time") {
    if (text.startsWith("Invalid timezone")) return { error: text };
    return { result: text };
  }
  const line = text.split("\n").find((item) => item.trim())?.trim() ?? "";
  if (!line) return { result: "Done" };
  return { result: line.length > 80 ? `${line.slice(0, 77)}…` : line };
}

export async function POST(request: Request) {
  const session = await requireUser();
  if (session instanceof Response) return session;
  const { userId, hash: userHash } = session;
  beginTurnPhases();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON." }, { status: 400 });
  }

  const payload = body as {
    messages?: unknown;
    model?: unknown;
    chatId?: unknown;
    agentId?: unknown;
    approval?: unknown;
  };
  const chatId = readChatId(payload.chatId);
  if (!chatId) {
    return Response.json({ error: "chatId is required." }, { status: 400 });
  }
  const threadId = chatId;
  const ownedChat = await timePhase("db", () => getOwnedChat(userId, chatId));
  if (!ownedChat) {
    return Response.json({ error: "Chat not found." }, { status: 404 });
  }
  const requestedAgentId = readAgentId(payload.agentId);
  if (requestedAgentId && requestedAgentId !== ownedChat.agentId) {
    return Response.json({ error: "Chat not found." }, { status: 404 });
  }
  const origin = new URL(request.url).origin;
  const agentId = ownedChat.agentId;
  await timePhase("db", () => ensureTemplates());
  const owned = await timePhase("db", () => getOwnedAgent(userId, agentId));
  if (!owned) {
    return Response.json({ error: "That agent was not found." }, { status: 404 });
  }
  if (!(await isAllowedModel(owned.model))) {
    return Response.json({ error: "That agent's model is not allowed." }, { status: 400 });
  }
  const modelId = owned.model;
  const maxCost = owned.budgets.maxCostUsdPerRun;

  const abort = new AbortController();
  const searchBudget = createSearchBudget({
    maxSearches: owned.budgets.maxSearches,
    maxSubagents: owned.budgets.maxSubagents,
    maxToolCallsPerResearcher: owned.budgets.maxToolCallsPerResearcher,
  });
  const dataBudget = createDataBudget(owned.budgets.maxDataCalls);
  const runState = { output: "", budgetHit: false, failed: false, pendingApproval: false };
  let draft = payload.approval !== undefined ? continueRun(threadId) : undefined;
  if (draft) {
    searchBudget.turnSearches = draft.searches;
    searchBudget.spawned = draft.subagents;
    dataBudget.calls = draft.dataCalls;
  }
  const spend = {
    search: draft?.searchCostUsd ?? 0,
    data: draft?.dataCostUsd ?? 0,
    image: draft?.imageCostUsd ?? 0,
  };
  const noteToolCost = (name: string, result: string) => {
    const spec = toolSpec(name);
    let usd = costOf(name);
    try {
      const receipt = JSON.parse(bareResult(result)) as { result_id?: unknown; costUsd?: unknown; cached?: unknown };
      if (typeof receipt?.result_id === "string" && typeof receipt.costUsd === "number") {
        if (receipt.cached === true) return;
        usd = receipt.costUsd;
      }
    } catch {
      // The tool result was not a receipt.
    }
    if (!spec || usd <= 0) return;
    if (/"cached"\s*:\s*true/.test(result)) return;
    if (limitReached(result) || result === DATA_BUDGET_MESSAGE) return;
    if (/"success"\s*:\s*false/.test(result)) return;
    if (result.startsWith("Web search failed") || result.startsWith("Page fetch failed") || result.startsWith("Set ")) {
      return;
    }
    if (spec.provider === "tavily") spend.search = roundUsd(spend.search + usd);
    else if (spec.provider === "apialt" || spec.provider === "apify") spend.data = roundUsd(spend.data + usd);
  };
  const priorSubagents = draft?.subagents ?? 0;
  const turnRecord = createTurnRecord();
  let assistantMessageId: string | undefined;
  let agent: Awaited<ReturnType<typeof getAgent>>;

  const openAgent = async (requestText = "") => {
    const callbackUrl = `${origin}/connections`;
    const parent = await resolveTools(userId, owned.allowedTools, callbackUrl, { dataCategories: owned.dataCategories });
    const memory = memoryTools(userId, owned.id);
    const subagents = [];
    const subNotes: string[] = [];
    for (const sub of owned.subagents) {
      const resolved = await resolveTools(userId, sub.allowedTools, callbackUrl, {
        connect: false,
        dataCategories: owned.dataCategories,
      });
      subNotes.push(...resolved.notes);
      subagents.push({
        name: sub.name,
        description: sub.description,
        instructions: sub.instructions,
        tools: resolved.tools,
        model: sub.model || subagentModelId(modelId),
        maxModelCalls: sub.budgets.maxModelCalls,
        approvalTools: resolved.approvalTools,
      });
    }
    const notes = [...new Set([...parent.notes, ...subNotes])];
    const entityTypes = entityTypesFor([...owned.allowedTools, ...owned.subagents.flatMap((sub) => sub.allowedTools)]);
    const entitiesBlock = await timePhase("db", () => knownEntitiesBlock(userId, entityTypes));
    const built = await getAgent(modelId, {
      userId,
      agentId: owned.id,
      instructions: owned.instructions,
      memoryBlock: await timePhase("db", () =>
        preloadMemory(userId, owned.id, owned.memoryKinds, { text: requestText, entityTypes }),
      ),
      tools: [...parent.tools, ...memory],
      subagents,
      approvalTools: [
        ...parent.approvalTools,
        ...memory.filter((item) => needsApproval(item.name)).map((item) => item.name),
      ],
      connected: parent.connected,
      missing: parent.missing,
      notes,
      entitiesBlock,
      maxSearches: owned.budgets.maxSearches,
      maxSubagents: owned.budgets.maxSubagents,
    });
    rememberThread(threadId, built);
    return built;
  };
  let agentStream: Awaited<ReturnType<typeof agent.stream>>;
  const streamConfig = {
    // Persist a checkpoint when the run exits or interrupts, not after every step.
    durability: "exit" as const,
    streamMode: "messages" as const,
    subgraphs: true,
    signal: abort.signal,
    configurable: {
      __pregel_durability: "exit",
      thread_id: threadId,
      userId,
      chatId: threadId,
      runId: "",
      dataCategories: owned.dataCategories,
      searchBudget,
      dataBudget,
    },
  };
  try {
    if (payload.approval !== undefined) {
      const decisions = readDecisions(payload.approval);
      if (!decisions) {
        return Response.json({ error: "approval.decisions must be approve, edit, or reject." }, { status: 400 });
      }
      agent = agentForThread(threadId) ?? (await openAgent());
      const state = await agent.getState({ configurable: { thread_id: threadId } });
      const pending = readApprovals(state);
      if (pending.length === 0) {
        return Response.json({ error: "Nothing is waiting for approval." }, { status: 409 });
      }
      if (decisions.length !== pending.length) {
        return Response.json({ error: "Every pending action needs one decision." }, { status: 400 });
      }
      executedArgs.delete(threadId);
      const fromCheckpoint = checkpointToolArgs(state);
      for (let index = 0; index < decisions.length; index += 1) {
        const decision = decisions[index];
        const action = pending[index];
        if (decision.type === "edit" && decision.editedAction.name !== action.name) {
          return Response.json({ error: "An edit cannot change which action runs." }, { status: 400 });
        }
        const saved = [...fromCheckpoint].reverse().find((item) => item.name === action.name);
        const args =
          decision.type === "edit"
            ? decision.editedAction.args
            : Object.keys(action.args).length > 0
              ? action.args
              : (saved?.args ?? action.args);
        if (decision.type !== "reject") queueExecuted(threadId, action.name, args);
        console.log(
          `[chat] user=${userHash} tool=${action.name} args=${clipLog(JSON.stringify(args))} decision=${decision.type}`,
        );
      }
      if (!draft) {
        const previous = await timePhase("db", () => latestAssistant(userId, threadId));
        draft = beginRun(threadId, {
          agentId: owned.id,
          userId,
          chatId: threadId,
          input: "Continued after approval.",
        });
        if (previous) {
          draft.output = previous.content;
          const events =
            previous.toolEvents && typeof previous.toolEvents === "object" && !Array.isArray(previous.toolEvents)
              ? previous.toolEvents
              : null;
          turnRecord.seed(events);
        }
      }
      if (decisions.every((decision) => decision.type === "reject")) markRejected(threadId);
      streamConfig.configurable.runId = draft.runId;
      agentStream = await agent.stream(new Command({ resume: { decisions } }), streamConfig);
    } else {
      const messages = payload.messages;
      if (!Array.isArray(messages) || messages.length === 0 || !messages.every(isChatMessage)) {
        return Response.json(
          { error: "messages must be a non-empty list of { role, content }." },
          { status: 400 },
        );
      }
      const last = messages[messages.length - 1];
      if (last.role !== "user") {
        return Response.json({ error: "The latest message must be from the user." }, { status: 400 });
      }
      agent = await openAgent(last.content);
      let keepLatestOnly = false;
      try {
        const state = await agent.getState({ configurable: { thread_id: threadId } });
        if (readApprovals(state).length > 0) {
          return Response.json({ error: "Approve or reject the pending action first." }, { status: 409 });
        }
        if (checkpointMessageCount(state) > 0) {
          const cleared = await clearThread(threadId);
          if (!cleared) keepLatestOnly = true;
        }
      } catch (error) {
        console.error("[chat] could not read the thread", error);
      }
      const savedUser = await timePhase("db", () => addUserMessage(userId, threadId, last.content));
      if (!savedUser) return Response.json({ error: "Chat not found." }, { status: 404 });
      const opened = await timePhase("db", () => openAssistantMessage(userId, threadId));
      assistantMessageId = opened?.id;
      const history = await timePhase("db", () => recentModelMessages(userId, threadId, 20));
      const inputMessages = keepLatestOnly ? [{ role: "user" as const, content: last.content }] : history;
      executedArgs.delete(threadId);
      draft = beginRun(threadId, {
        agentId: owned.id,
        userId,
        chatId: threadId,
        input: last.content,
      });
      streamConfig.configurable.runId = draft.runId;
      agentStream = await agent.stream({ messages: inputMessages }, streamConfig);
    }
  } catch (error) {
    console.error("[chat] stream failed", error);
    logTotal(modelId, emptyTurn(), spend);
    if (assistantMessageId) {
      await timePhase("db", () =>
        saveAssistantMessage(userId, threadId, assistantMessageId, runState.output, turnRecord.snapshot()),
      );
    }
    await timePhase("db", () =>
      finishRun(threadId, null, {
        output: runState.output,
        pendingApproval: false,
        budgetHit: false,
        failed: true,
        searchCostUsd: spend.search,
        dataCostUsd: spend.data,
        imageCostUsd: spend.image,
        dataCalls: dataBudget.calls,
      }),
    );
    console.log(`[chat] phase ${phaseSummary()}`);
    const raw = error instanceof Error ? error.message : "The agent failed.";
    const message = /invalid api key|apikey_invalidapikey|ak_/i.test(raw)
      ? composioErrorMessage(error)
      : raw.length > 300
        ? "The agent failed."
        : raw;
    return Response.json({ error: message }, { status: 500 });
  }

  const turn = emptyTurn();
  if (draft) {
    turn.calls = draft.calls;
    turn.searches = draft.searches;
    turn.fetches = draft.fetches;
    turn.subagents = draft.subagents;
    turn.inputTokens = draft.inputTokens;
    turn.outputTokens = draft.outputTokens;
    turn.orchestratorCostUsd = draft.orchestratorCostUsd;
    turn.subagentCostUsd = draft.subagentCostUsd;
    if (draft.calls > 0) turn.orchestratorSawUsage = true;
    if (draft.subagents > 0) turn.subagentSawUsage = true;
    runState.output = draft.output;
  }
  // Fresh for this request. A later message must not continue #3, #4, ...
  const researcherOrder: string[] = [];
  const namespaceAlias = new Map<string, string>();
  let stepBudgetLogged = false;

  const warnStepBudget = () => {
    if (stepBudgetLogged) return;
    stepBudgetLogged = true;
    console.warn("[chat] WARN step budget hit: researcher reached 5 model calls");
  };

  type Actor = {
    who: string;
    modelId: string;
    callText: string;
    emittedChars: number;
    callHadToolCalls: boolean;
    calls: number;
    pending: PendingCall[];
    stepWarned: boolean;
  };

  const actors = new Map<string, Actor>();
  const orchestrator: Actor = {
    who: "orchestrator",
    modelId,
    callText: "",
    emittedChars: 0,
    callHadToolCalls: false,
    calls: 0,
    pending: [],
    stepWarned: false,
  };
  actors.set("orchestrator", orchestrator);

  function researcherWho(toolCallId: string): string {
    let index = researcherOrder.indexOf(toolCallId);
    if (index === -1) {
      researcherOrder.push(toolCallId);
      index = researcherOrder.length - 1;
      const total = priorSubagents + researcherOrder.length;
      turn.subagents = total;
      searchBudget.spawned = total;
      if (total > searchBudget.maxSubagents) searchBudget.blockedResearchers.add(toolCallId);
    }
    return `researcher #${priorSubagents + index + 1}`;
  }

  function actorForNamespace(toolCallId: string | undefined): Actor {
    if (!toolCallId) return orchestrator;
    const existing = actors.get(toolCallId);
    if (existing) return existing;
    const actor: Actor = {
      who: researcherWho(toolCallId),
      modelId: subagentModelId(modelId),
      callText: "",
      emittedChars: 0,
      callHadToolCalls: false,
      calls: 0,
      pending: [],
      stepWarned: false,
    };
    actors.set(toolCallId, actor);
    return actor;
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: unknown) => {
        if (event && typeof event === "object") turnRecord.note(event as Parameters<typeof turnRecord.note>[0]);
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const emitText = (text: string) => {
        runState.output += text;
        send({ type: "text", text });
      };
      const overBudget = () => {
        if (runState.budgetHit) return true;
        const cost = turn.orchestratorCostUsd + turn.subagentCostUsd + spend.search + spend.data + spend.image;
        if (cost <= maxCost) return false;
        runState.budgetHit = true;
        abort.abort();
        return true;
      };

      let planText = "";
      let loggedGoal = "";
      let loggedDone = "";

      const notePlan = (extra: string, flush = false) => {
        planText += extra;
        const line = (label: string) => {
          const match = planText.match(new RegExp(`^${label}:[ \\t]*([^\\n]*)`, "m"));
          if (!match || match.index === undefined) return "";
          const end = match.index + match[0].length;
          if (!flush && planText[end] !== "\n") return "";
          return match[1].trim();
        };
        const goal = line("Goal");
        const doneWhen = line("Done when");
        if ((!goal && !doneWhen) || (goal === loggedGoal && doneWhen === loggedDone)) return;
        loggedGoal = goal;
        loggedDone = doneWhen;
        console.log(`[chat] goal=${JSON.stringify(goal)} done_when=${JSON.stringify(doneWhen)}`);
        send({ type: "goal", goal, doneWhen });
      };

      const readTodos = (raw: string): TodoItem[] | undefined => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return undefined;
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
        const todos = (parsed as { todos?: unknown }).todos;
        if (!Array.isArray(todos)) return undefined;
        const items: TodoItem[] = [];
        for (const item of todos) {
          if (!item || typeof item !== "object") continue;
          const record = item as { content?: unknown; status?: unknown };
          const content = typeof record.content === "string" ? record.content.trim() : "";
          const status = record.status;
          if (!content) continue;
          if (status !== "pending" && status !== "in_progress" && status !== "completed") continue;
          items.push({ content, status });
        }
        return items.length > 0 ? items : undefined;
      };

      const publishTodos = (call: PendingCall) => {
        if (call.name !== "write_todos" || call.todosLogged) return;
        const todos = readTodos(call.args);
        if (!todos) return;
        call.todosLogged = true;
        console.log(
          `[chat] todos ${todos.map((item) => `${item.status} ${JSON.stringify(item.content)}`).join(" | ")}`,
        );
        send({ type: "todos", todos });
      };

      const announceTask = (call: PendingCall) => {
        if (call.announced || call.name !== "task" || call.id === "") return;
        let args: Record<string, unknown>;
        try {
          const parsed = JSON.parse(call.args || "") as unknown;
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
          args = parsed as Record<string, unknown>;
        } catch {
          return;
        }
        if (typeof args.description !== "string" || typeof args.subagent_type !== "string") return;
        call.announced = true;
        researcherWho(call.id);
        send({
          type: "subagent",
          id: call.id,
          name: args.subagent_type,
          task: args.description,
        });
      };

      const announceToolStart = (call: PendingCall, subagentId: string | undefined) => {
        if (call.started || call.name === "" || call.id === "") return;
        if (
          call.name === "task" ||
          call.name === "write_todos" ||
          call.name === "connect_app" ||
          needsApproval(call.name)
        ) {
          return;
        }
        let args: Record<string, unknown>;
        try {
          const parsed = JSON.parse(call.args || "") as unknown;
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
          args = parsed as Record<string, unknown>;
        } catch {
          return;
        }
        call.started = true;
        send({
          type: "tool",
          phase: "start",
          id: call.id,
          name: call.name,
          args,
          detail: toolDetail(call.name, args),
          ...(subagentId ? { subagentId } : {}),
        });
      };

      try {
        try {
        setPhaseMode("llm");
        for await (const event of agentStream) {
          if (runState.budgetHit) break;
          const { namespace, message, metadata } = readStreamPart(event);
          if (!message) continue;
          const actor = actorForNamespace(researcherIdFor(namespace, metadata, namespaceAlias));
          const fromOrchestrator = actor === orchestrator;

          if (AIMessageChunk.isInstance(message)) {
            setPhaseMode("llm");
            const text = message.text;
            const hadToolCalls = Boolean(
              message.tool_call_chunks?.length || message.tool_calls?.length,
            );
            if (text) actor.callText += text;
            if (hadToolCalls) actor.callHadToolCalls = true;
            if (message.response_metadata?.finish_reason === "length") {
              console.warn("[chat] WARN output truncated");
            }
            if (fromOrchestrator && text) notePlan(text);
            if (!fromOrchestrator && actor.callText.includes("Model call limits exceeded")) {
              actor.stepWarned = true;
              warnStepBudget();
            }

            absorbToolChunks(message, actor.pending);
            const usage = readUsage(message);
            if (usage) {
              actor.calls += 1;
              turn.calls += 1;
              turn.inputTokens += usage.input;
              turn.outputTokens += usage.output;
              if (fromOrchestrator) {
                turn.orchestratorSawUsage = true;
                if (usage.cost === null) turn.orchestratorMissingCost = true;
                else turn.orchestratorCostUsd += usage.cost;
              } else {
                turn.subagentSawUsage = true;
                if (usage.cost === null) turn.subagentMissingCost = true;
                else turn.subagentCostUsd += usage.cost;
              }
              if (fromOrchestrator) notePlan("\n", true);
              logModelCall(
                actor.who,
                actor.modelId,
                actor.calls,
                usage,
                actor.callText,
                actor.callHadToolCalls,
              );
              const pendingTools = actor.pending.filter((call) => !call.emitted && call.name !== "");
              const todoTick =
                fromOrchestrator &&
                pendingTools.length > 0 &&
                pendingTools.every((call) => call.name === "write_todos");
              if (todoTick && actor.callText.length > actor.emittedChars) {
                emitText(actor.callText.slice(actor.emittedChars));
              }
              setPhaseMode(actor.callHadToolCalls ? "tools" : "idle");
              actor.callText = "";
              actor.emittedChars = 0;
              actor.callHadToolCalls = false;
              overBudget();
            }

            const runningSubagentId = fromOrchestrator
              ? undefined
              : researcherIdFor(namespace, metadata, namespaceAlias);
            for (const call of actor.pending) {
              if (fromOrchestrator) {
                announceTask(call);
                publishTodos(call);
              }
              announceToolStart(call, runningSubagentId);
            }

            if (!fromOrchestrator || !text || hadToolCalls) continue;
            emitText(text);
            actor.emittedChars += text.length;
            continue;
          }

          if (ToolMessage.isInstance(message)) {
            setPhaseMode("tools");
            const call =
              actor.pending.find(
                (item) => !item.emitted && item.id !== "" && item.id === message.tool_call_id,
              ) ??
              actor.pending.find((item) => !item.emitted && item.name === message.name) ??
              actor.pending.find((item) => !item.emitted);
            let args = parseArgs(call?.args ?? "");
            if (call) call.emitted = true;
            const result = message.text ?? "";
            const toolName = message.name ?? "unknown";
            noteToolCost(toolName, result);
            if (toolName === "web_search") {
              const blocked = limitReached(result);
              if (!blocked) turn.searches += 1;
              if (overBudget()) break;
              const query = typeof args.query === "string" ? args.query : JSON.stringify(args);
              console.log(
                `[chat] user=${userHash} who=${actor.who} tool name=web_search query=${JSON.stringify(query)} result_chars=${result.length}${blocked ? " budget=used" : ""}`,
              );
            } else if (toolName === "fetch_page") {
              const blocked = limitReached(result);
              if (!blocked) turn.fetches += 1;
              if (overBudget()) break;
              const url = typeof args.url === "string" ? args.url : JSON.stringify(args);
              console.log(
                `[chat] user=${userHash} who=${actor.who} tool name=fetch_page url=${JSON.stringify(url)} result_chars=${result.length}${blocked ? " budget=used" : ""}`,
              );
            } else if (toolName === "connect_app") {
              console.log(
                `[chat] user=${userHash} tool=connect_app args=${clipLog(JSON.stringify(args))} decision=connect result=${clipLog(result)}`,
              );
              const card = parseConnect(result);
              if (card) {
                send({ type: "connect", app: card.app, url: card.url, toolkit: card.toolkit });
                emitText(`${card.app} is not connected. Use the Connect button, then ask again.\n`);
              } else {
                emitText(`${result}\n`);
              }
              continue;
            } else if (toolName === "task") {
              const task = typeof args.description === "string" ? args.description : JSON.stringify(args);
              console.log(
                `[chat] who=${actor.who} tool name=task task=${JSON.stringify(task)} result_chars=${result.length}`,
              );
              const status = reportStatus(result);
              const taskId = call?.id || message.tool_call_id;
              if (status && taskId) {
                console.log(`[chat] who=${researcherWho(taskId)} STATUS=${status}`);
                send({ type: "subagent", id: taskId, name: "researcher", status });
              }
            } else if (toolName === "write_todos") {
              if (call) publishTodos(call);
            } else {
              const ran = needsApproval(toolName) ? takeExecuted(threadId, toolName, args) : args;
              console.log(
                `[chat] user=${userHash} who=${actor.who} tool=${toolName} args=${clipLog(JSON.stringify(ran))} result=${clipLog(result)}`,
              );
              args = ran;
              if (toolSpec(toolName)?.provider === "apialt" || toolSpec(toolName)?.provider === "tavily") {
                if (overBudget()) break;
              }
              const toolkit = toolkitOf(toolName);
              if (toolkit && isAuthFailure(result)) {
                try {
                  const url = await connectUrl(userId, toolkit, `${origin}/connections`);
                  emitText(`${toolkitLabel(toolkit)} is disconnected. Connect it, then ask again.\n`);
                  send({ type: "connect", app: toolkitLabel(toolkit), url, toolkit });
                } catch (error) {
                  emitText(`${toolkitLabel(toolkit)} is disconnected. ${composioErrorMessage(error)}\n`);
                }
              }
            }
            if (toolName === "task" || toolName === "write_todos") {
              if (toolName === "task" && result.includes("Model call limits exceeded")) warnStepBudget();
              continue;
            }
            const subagentId = fromOrchestrator
              ? undefined
              : researcherIdFor(namespace, metadata, namespaceAlias);
            const stored = receiptItemCount(result);
            if (stored !== null) {
              console.log(
                `[chat] who=${actor.who} tool=${toolName} receipt_chars=${bareResult(result).length} items=${stored}`,
              );
            }
            const outcome = toolOutcome(toolName, result);
            send({
              type: "tool",
              phase: "end",
              id: call?.id || message.tool_call_id || toolName,
              name: toolName,
              args,
              detail: toolDetail(toolName, args),
              ...outcome,
              ...(subagentId ? { subagentId } : {}),
            });
          }
        }
        } catch (error) {
          const aborted = error instanceof Error && error.name === "AbortError";
          if (!runState.budgetHit && !aborted) throw error;
          runState.budgetHit = true;
        }

        if (runState.budgetHit) {
          emitText(`\nStopped: this run reached its $${maxCost.toFixed(2)} cost limit.\n`);
        } else {
        try {
          const state = await agent.getState({ configurable: { thread_id: threadId } });
          const actions = readApprovals(state);
          if (actions.length > 0) {
            runState.pendingApproval = true;
            for (const action of actions) {
              console.log(
                `[chat] user=${userHash} tool=${action.name} args=${clipLog(JSON.stringify(action.args))} decision=pending`,
              );
            }
            const presented = [];
            for (const action of actions) {
              if (!action.name.startsWith("linkedin_")) {
                presented.push(action);
                continue;
              }
              try {
                const author = await linkedInAuthorFor(userId, action.name, action.args);
                presented.push(author ? { ...action, author } : action);
              } catch {
                presented.push(action);
              }
            }
            send({ type: "approval", actions: presented });
          }
        } catch (error) {
          console.error("[chat] could not read approval state", error);
          emitText("The action could not be prepared for approval. Try again.\n");
        }
        }

        const totalTokens = turn.inputTokens + turn.outputTokens;
        send({
          type: "usage",
          calls: turn.calls,
          searches: turn.searches,
          subagents: turn.subagents,
          tokens: totalTokens,
          orchestratorCost: turn.orchestratorSawUsage && !turn.orchestratorMissingCost
            ? roundUsd(turn.orchestratorCostUsd)
            : null,
          subagentCost: turn.subagents === 0
            ? 0
            : turn.subagentSawUsage && !turn.subagentMissingCost
              ? roundUsd(turn.subagentCostUsd)
              : null,
          searchCost: roundUsd(spend.search),
          dataCost: roundUsd(spend.data),
          imageCost: roundUsd(spend.image),
        });
      } catch (error) {
        runState.failed = true;
        console.error("[chat] stream failed", error);
        controller.error(error);
        return;
      } finally {
        logTotal(modelId, turn, spend);
        await timePhase("db", () =>
          saveAssistantMessage(userId, threadId, assistantMessageId, runState.output, turnRecord.snapshot()),
        );
        await timePhase("db", () =>
          finishRun(threadId, snapshot(turn), {
            output: runState.output,
            pendingApproval: runState.pendingApproval,
            budgetHit: runState.budgetHit,
            failed: runState.failed,
            searchCostUsd: spend.search,
            dataCostUsd: spend.data,
            imageCostUsd: spend.image,
            dataCalls: dataBudget.calls,
          }),
        );
        console.log(`[chat] phase ${phaseSummary()}`);
      }

      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
