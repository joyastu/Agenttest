import type { StoredToolEvents } from "@/lib/chats";

type ToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  state: string;
  detail?: string;
  result?: string;
  error?: string;
};

type Subagent = {
  id: string;
  name: string;
  task: string;
  tools: ToolCall[];
  status: string;
};

type Plan = { goal: string; doneWhen: string; todos: unknown[] };

type StreamEvent = {
  type?: string;
  text?: string;
  name?: string;
  args?: Record<string, unknown>;
  id?: string;
  phase?: string;
  detail?: string;
  result?: string;
  error?: string;
  task?: string;
  status?: string;
  goal?: string;
  doneWhen?: string;
  todos?: unknown[];
  subagentId?: string;
  calls?: number;
  searches?: number;
  subagents?: number;
  tokens?: number;
  orchestratorCost?: number | null;
  subagentCost?: number | null;
  searchCost?: number;
  dataCost?: number;
  imageCost?: number;
  app?: string;
  url?: string;
  actions?: unknown[];
};

export function createTurnRecord() {
  const tools: ToolCall[] = [];
  const subagents: Subagent[] = [];
  let plan: Plan | null = null;
  let usage: StoredToolEvents["usage"] = null;
  let connects: Array<{ app: string; url: string }> = [];
  let approval: unknown[] | null = null;
  let approvalThisSegment = false;

  const seed = (value: StoredToolEvents | null | undefined) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value.tools)) tools.push(...(value.tools as ToolCall[]));
    if (Array.isArray(value.subagents)) subagents.push(...(value.subagents as Subagent[]));
    if (value.plan && typeof value.plan === "object") plan = value.plan as Plan;
    if (value.usage && typeof value.usage === "object") usage = value.usage;
    if (Array.isArray(value.connects)) connects = value.connects as Array<{ app: string; url: string }>;
    if (Array.isArray(value.approval)) approval = value.approval;
  };

  const note = (event: StreamEvent) => {
    if (event.type === "goal") {
      plan = {
        goal: event.goal ?? plan?.goal ?? "",
        doneWhen: event.doneWhen ?? plan?.doneWhen ?? "",
        todos: plan?.todos ?? [],
      };
    } else if (event.type === "todos" && event.todos) {
      plan = { goal: plan?.goal ?? "", doneWhen: plan?.doneWhen ?? "", todos: event.todos };
    } else if (event.type === "subagent" && event.id && (event.name || event.status)) {
      const existing = subagents.find((agent) => agent.id === event.id);
      if (existing) {
        if (event.name) existing.name = event.name;
        existing.task = event.task ?? existing.task;
        existing.status = event.status ?? existing.status;
      } else {
        subagents.push({
          id: event.id,
          name: event.name ?? "researcher",
          task: event.task ?? "",
          tools: [],
          status: event.status ?? "",
        });
      }
    } else if (event.type === "tool" && event.name) {
      const id = event.id || event.name;
      const tool: ToolCall = {
        id,
        name: event.name,
        args: event.args ?? {},
        state: event.phase === "start" ? "input-available" : event.error ? "output-error" : "output-available",
        detail: event.detail,
        result: event.result,
        error: event.error,
      };
      let list = tools;
      if (event.subagentId) {
        let parent = subagents.find((agent) => agent.id === event.subagentId);
        if (!parent) {
          parent = { id: event.subagentId, name: "researcher", task: "", tools: [], status: "" };
          subagents.push(parent);
        }
        list = parent.tools;
      }
      const index = list.findIndex((item) => item.id === id);
      if (index === -1) list.push(tool);
      else list[index] = { ...list[index], ...tool, detail: tool.detail ?? list[index].detail, result: tool.result ?? list[index].result, error: tool.error ?? list[index].error };
    } else if (event.type === "usage" && typeof event.calls === "number" && typeof event.tokens === "number") {
      usage = {
        calls: event.calls,
        searches: event.searches ?? 0,
        subagents: event.subagents ?? 0,
        tokens: event.tokens,
        orchestratorCost: typeof event.orchestratorCost === "number" ? event.orchestratorCost : null,
        subagentCost: typeof event.subagentCost === "number" ? event.subagentCost : null,
        searchCost: event.searchCost ?? 0,
        dataCost: event.dataCost ?? 0,
        imageCost: event.imageCost ?? 0,
      };
    } else if (event.type === "connect" && event.app && event.url) {
      if (!connects.some((item) => item.url === event.url)) connects = [...connects, { app: event.app, url: event.url }];
    } else if (event.type === "approval" && event.actions && event.actions.length > 0) {
      approvalThisSegment = true;
      approval = event.actions;
    }
  };

  const snapshot = (): StoredToolEvents => ({
    tools,
    subagents,
    plan,
    usage,
    connects,
    approval: approvalThisSegment ? approval : null,
  });
  return { note, seed, snapshot };
}
