export type ApprovalAction = {
  name: string;
  args: Record<string, unknown>;
};

export type Decision =
  | { type: "approve" }
  | { type: "reject"; message?: string }
  | { type: "edit"; editedAction: { name: string; args: Record<string, unknown> } };

type InterruptState = {
  tasks?: Array<{ interrupts?: Array<{ value?: unknown }> }>;
  values?: unknown;
};

export function readArgs(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return readArgs(JSON.parse(value) as unknown);
    } catch {
      return {};
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function collectToolArgs(value: unknown, into: Array<{ name: string; args: Record<string, unknown> }>) {
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  const calls = record.tool_calls ?? record.toolCalls;
  if (Array.isArray(calls)) {
    for (const call of calls) {
      if (!call || typeof call !== "object") continue;
      const name = (call as { name?: unknown }).name;
      if (typeof name !== "string") continue;
      const args = readArgs((call as { args?: unknown }).args);
      if (Object.keys(args).length > 0) into.push({ name, args });
    }
  }
  if (record.kwargs) collectToolArgs(record.kwargs, into);
}

export function checkpointToolArgs(state: InterruptState): Array<{ name: string; args: Record<string, unknown> }> {
  const found: Array<{ name: string; args: Record<string, unknown> }> = [];
  if (!state.values || typeof state.values !== "object") return found;
  const messages = (state.values as { messages?: unknown }).messages;
  if (!Array.isArray(messages)) return found;
  for (const message of messages) collectToolArgs(message, found);
  return found;
}

export function readApprovals(state: InterruptState): ApprovalAction[] {
  const actions: ApprovalAction[] = [];
  for (const task of state.tasks ?? []) {
    for (const interrupt of task.interrupts ?? []) {
      const value = interrupt.value;
      if (!value || typeof value !== "object") continue;
      const requests = (value as { actionRequests?: unknown }).actionRequests;
      if (!Array.isArray(requests)) continue;
      for (const request of requests) {
        if (!request || typeof request !== "object") continue;
        const name = (request as { name?: unknown }).name;
        if (typeof name !== "string") continue;
        actions.push({ name, args: readArgs((request as { args?: unknown }).args) });
      }
    }
  }
  return actions;
}

export function checkpointMessageCount(state: InterruptState): number {
  if (!state.values || typeof state.values !== "object") return 0;
  const messages = (state.values as { messages?: unknown }).messages;
  return Array.isArray(messages) ? messages.length : 0;
}

export function readDecisions(value: unknown): Decision[] | undefined {
  if (!value || typeof value !== "object") return undefined;
  const decisions = (value as { decisions?: unknown }).decisions;
  if (!Array.isArray(decisions) || decisions.length === 0) return undefined;
  const parsed: Decision[] = [];
  for (const item of decisions) {
    if (!item || typeof item !== "object") return undefined;
    const decision = item as { type?: unknown; message?: unknown; editedAction?: unknown };
    if (decision.type === "approve") {
      parsed.push({ type: "approve" });
      continue;
    }
    if (decision.type === "reject") {
      if (decision.message !== undefined && typeof decision.message !== "string") return undefined;
      parsed.push({
        type: "reject",
        message: typeof decision.message === "string" ? decision.message : "The user rejected this action.",
      });
      continue;
    }
    if (decision.type === "edit") {
      const action = decision.editedAction as { name?: unknown; args?: unknown } | undefined;
      if (
        !action ||
        typeof action.name !== "string" ||
        !action.args ||
        typeof action.args !== "object" ||
        Array.isArray(action.args)
      ) {
        return undefined;
      }
      parsed.push({
        type: "edit",
        editedAction: { name: action.name, args: action.args as Record<string, unknown> },
      });
      continue;
    }
    return undefined;
  }
  return parsed;
}
