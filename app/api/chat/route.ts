import { AIMessageChunk, ToolMessage } from "langchain";
import {
  createSearchBudget,
  FETCH_BUDGET_MESSAGE,
  getAgent,
  SEARCH_BUDGET_MESSAGE,
  subagentModelId,
} from "@/lib/agent";
import { isAllowedModel } from "@/lib/models";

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

function envUsd(name: string): number {
  const raw = process.env[name]?.trim();
  if (!raw) return 0;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function searchLineCost(turn: TurnUsage): number {
  return turn.searches * envUsd("SEARCH_COST_USD") + turn.fetches * envUsd("FETCH_COST_USD");
}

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

function logTotal(modelId: string, turn: TurnUsage) {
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
  const searchCost = formatUsd(searchLineCost(turn));
  console.log(
    `[chat] TOTAL model=${modelId} calls=${turn.calls} subagents=${turn.subagents} searches=${turn.searches} input_tokens=${input} output_tokens=${output} total_tokens=${total} orchestrator_cost_usd=${orchestratorCost} subagent_cost_usd=${subagentCost} search_cost_usd=${searchCost}`,
  );
}

type PendingCall = {
  id: string;
  name: string;
  args: string;
  emitted: boolean;
  announced: boolean;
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
      current = { id: "", name: "", args: "", emitted: false, announced: false, todosLogged: false };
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

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON." }, { status: 400 });
  }

  const payload = body as { messages?: unknown; model?: unknown };
  const messages = payload.messages;
  if (!Array.isArray(messages) || messages.length === 0 || !messages.every(isChatMessage)) {
    return Response.json(
      { error: "messages must be a non-empty list of { role, content }." },
      { status: 400 },
    );
  }

  if (typeof payload.model !== "string" || !(await isAllowedModel(payload.model))) {
    return Response.json(
      { error: "Model is not in the allowlist." },
      { status: 400 },
    );
  }
  const modelId = payload.model;

  let agent: Awaited<ReturnType<typeof getAgent>>;
  try {
    agent = await getAgent(modelId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start the agent.";
    return Response.json({ error: message }, { status: 500 });
  }

  const searchBudget = createSearchBudget();
  let agentStream: Awaited<ReturnType<typeof agent.stream>>;
  try {
    agentStream = await agent.stream(
      { messages },
      {
        streamMode: "messages",
        subgraphs: true,
        configurable: { searchBudget },
      },
    );
  } catch (error) {
    console.error("[chat] stream failed", error);
    logTotal(modelId, emptyTurn());
    const message = error instanceof Error ? error.message : "The agent failed.";
    return Response.json({ error: message }, { status: 500 });
  }

  const turn = emptyTurn();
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
      turn.subagents = researcherOrder.length;
      searchBudget.spawned = researcherOrder.length;
    }
    return `researcher #${index + 1}`;
  }

  function actorForNamespace(toolCallId: string | undefined): Actor {
    if (!toolCallId) return orchestrator;
    const existing = actors.get(toolCallId);
    if (existing) return existing;
    const actor: Actor = {
      who: researcherWho(toolCallId),
      modelId: subagentModelId(modelId),
      callText: "",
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
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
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

      try {
        for await (const event of agentStream) {
          const { namespace, message, metadata } = readStreamPart(event);
          if (!message) continue;
          const actor = actorForNamespace(researcherIdFor(namespace, metadata, namespaceAlias));
          const fromOrchestrator = actor === orchestrator;

          if (AIMessageChunk.isInstance(message)) {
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
              actor.callText = "";
              actor.callHadToolCalls = false;
            }

            absorbToolChunks(message, actor.pending);
            if (fromOrchestrator) {
              for (const call of actor.pending) {
                announceTask(call);
                publishTodos(call);
              }
            }

            if (!fromOrchestrator || !text || hadToolCalls) continue;
            send({ type: "text", text });
            continue;
          }

          if (ToolMessage.isInstance(message)) {
            const call =
              actor.pending.find(
                (item) => !item.emitted && item.id !== "" && item.id === message.tool_call_id,
              ) ??
              actor.pending.find((item) => !item.emitted && item.name === message.name) ??
              actor.pending.find((item) => !item.emitted);
            const args = parseArgs(call?.args ?? "");
            if (call) call.emitted = true;
            const result = message.text ?? "";
            const toolName = message.name ?? "unknown";
            if (toolName === "web_search") {
              const blocked = result === SEARCH_BUDGET_MESSAGE;
              if (!blocked) turn.searches += 1;
              const query = typeof args.query === "string" ? args.query : JSON.stringify(args);
              console.log(
                `[chat] who=${actor.who} tool name=web_search query=${JSON.stringify(query)} result_chars=${result.length}${blocked ? " budget=used" : ""}`,
              );
            } else if (toolName === "fetch_page") {
              const blocked = result === FETCH_BUDGET_MESSAGE;
              if (!blocked) turn.fetches += 1;
              const url = typeof args.url === "string" ? args.url : JSON.stringify(args);
              console.log(
                `[chat] who=${actor.who} tool name=fetch_page url=${JSON.stringify(url)} result_chars=${result.length}${blocked ? " budget=used" : ""}`,
              );
            } else if (toolName === "task") {
              const task = typeof args.description === "string" ? args.description : JSON.stringify(args);
              console.log(
                `[chat] who=${actor.who} tool name=task task=${JSON.stringify(task)} result_chars=${result.length}`,
              );
              const status = result.match(/^STATUS:\s*(done|partial|failed)\b/im)?.[1]?.toLowerCase();
              const taskId = call?.id || message.tool_call_id;
              if (status && taskId) {
                console.log(`[chat] who=${researcherWho(taskId)} STATUS=${status}`);
                send({ type: "subagent", id: taskId, name: "researcher", status });
              }
            } else if (toolName === "write_todos") {
              if (call) publishTodos(call);
            } else {
              console.log(
                `[chat] who=${actor.who} tool name=${toolName} args=${JSON.stringify(args)} result=${result}`,
              );
            }
            if (toolName === "task" || toolName === "write_todos") {
              if (toolName === "task" && result.includes("Model call limits exceeded")) warnStepBudget();
              continue;
            }
            const subagentId = fromOrchestrator
              ? undefined
              : researcherIdFor(namespace, metadata, namespaceAlias);
            send({
              type: "tool",
              name: toolName,
              args,
              ...(subagentId ? { subagentId } : {}),
            });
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
          searchCost: roundUsd(searchLineCost(turn)),
        });
      } catch (error) {
        console.error("[chat] stream failed", error);
        controller.error(error);
        return;
      } finally {
        logTotal(modelId, turn);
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
