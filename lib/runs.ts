import { prisma } from "@/lib/db";

const STORE_CHARS = 20000;

export type RunSnapshot = {
  calls: number;
  searches: number;
  fetches: number;
  subagents: number;
  inputTokens: number;
  outputTokens: number;
  orchestratorCostUsd: number;
  subagentCostUsd: number;
};

type Draft = RunSnapshot & {
  runId: string;
  agentId: string;
  userId: string;
  input: string;
  output: string;
  dataCalls: number;
  searchCostUsd: number;
  dataCostUsd: number;
  imageCostUsd: number;
  chatId: string;
  started: number;
  segmentStart: number;
  activeMs: number;
  rejected: boolean;
};

const drafts = new Map<string, Draft>();

function emptySnapshot(): RunSnapshot {
  return {
    calls: 0,
    searches: 0,
    fetches: 0,
    subagents: 0,
    inputTokens: 0,
    outputTokens: 0,
    orchestratorCostUsd: 0,
    subagentCostUsd: 0,
  };
}

function clip(value: string): string {
  return value.length > STORE_CHARS ? value.slice(0, STORE_CHARS) : value;
}

function roundUsd(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function beginRun(
  threadId: string,
  input: { agentId: string; userId: string; chatId: string; input: string },
): Draft {
  const now = Date.now();
  const draft: Draft = {
    ...emptySnapshot(),
    runId: crypto.randomUUID(),
    agentId: input.agentId,
    userId: input.userId,
    chatId: input.chatId,
    input: input.input,
    output: "",
    dataCalls: 0,
    searchCostUsd: 0,
    dataCostUsd: 0,
    imageCostUsd: 0,
    started: now,
    segmentStart: now,
    activeMs: 0,
    rejected: false,
  };
  drafts.set(threadId, draft);
  return draft;
}

export function continueRun(threadId: string): Draft | undefined {
  const draft = drafts.get(threadId);
  if (draft) draft.segmentStart = Date.now();
  return draft;
}

export function markRejected(threadId: string) {
  const draft = drafts.get(threadId);
  if (draft) draft.rejected = true;
}

export async function finishRun(
  threadId: string,
  turn: RunSnapshot | null,
  options: {
    output: string;
    pendingApproval: boolean;
    budgetHit: boolean;
    failed: boolean;
    searchCostUsd: number;
    dataCostUsd: number;
    imageCostUsd: number;
    dataCalls: number;
  },
): Promise<void> {
  const draft = drafts.get(threadId);
  if (!draft) return;
  draft.output = options.output || draft.output;
  if (turn) {
    draft.calls = turn.calls;
    draft.searches = turn.searches;
    draft.fetches = turn.fetches;
    draft.subagents = turn.subagents;
    draft.inputTokens = turn.inputTokens;
    draft.outputTokens = turn.outputTokens;
    draft.orchestratorCostUsd = turn.orchestratorCostUsd;
    draft.subagentCostUsd = turn.subagentCostUsd;
  }
  draft.activeMs += Math.max(0, Date.now() - draft.segmentStart);
  draft.segmentStart = Date.now();
  draft.dataCalls = options.dataCalls;
  draft.searchCostUsd = options.searchCostUsd;
  draft.dataCostUsd = options.dataCostUsd;
  draft.imageCostUsd = options.imageCostUsd;
  if (options.pendingApproval && !options.budgetHit && !options.failed) return;

  drafts.delete(threadId);
  const llmCostUsd = roundUsd(draft.orchestratorCostUsd + draft.subagentCostUsd);
  const searchCostUsd = roundUsd(draft.searchCostUsd);
  const dataCostUsd = roundUsd(draft.dataCostUsd);
  const imageCostUsd = roundUsd(draft.imageCostUsd);
  const status = options.failed
    ? "failed"
    : options.budgetHit
      ? "budget_hit"
      : draft.rejected
        ? "rejected"
        : "success";
  try {
    await prisma.run.create({
      data: {
        id: draft.runId,
        agentId: draft.agentId,
        userId: draft.userId,
        chatId: draft.chatId,
        input: clip(draft.input),
        output: clip(draft.output),
        status,
        llmCostUsd,
        searchCostUsd,
        dataCostUsd,
        imageCostUsd,
        totalCostUsd: roundUsd(llmCostUsd + searchCostUsd + dataCostUsd + imageCostUsd),
        inputTokens: draft.inputTokens,
        outputTokens: draft.outputTokens,
        searches: draft.searches,
        subagents: draft.subagents,
        durationMs: draft.activeMs,
      },
    });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    console.error(`[chat] could not save run${code ? ` (${code})` : ""}`);
  }
}
