import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma } from "@prisma/client";
import type { RunnableConfig } from "@langchain/core/runnables";
import { prisma } from "@/lib/db";

export const subagentScope = new AsyncLocalStorage<{ id: string }>();

export function currentSubagentId(config?: RunnableConfig): string {
  const scoped = subagentScope.getStore()?.id;
  if (scoped) return scoped;
  const metadata = config?.metadata?.lc_subagent_tool_call_id;
  return typeof metadata === "string" && metadata !== "" ? metadata : "subagent";
}

export function currentRunId(config?: RunnableConfig): string {
  const runId = config?.configurable?.runId;
  return typeof runId === "string" ? runId : "";
}

export async function saveFinding(input: {
  runId: string;
  subagentId: string;
  claim: string;
  evidence: unknown;
}): Promise<void> {
  const claim = input.claim.trim();
  if (!input.runId || !claim) return;
  await prisma.finding.create({
    data: {
      runId: input.runId,
      subagentId: input.subagentId || "subagent",
      claim: claim.slice(0, 2000),
      evidence: input.evidence as Prisma.InputJsonValue,
    },
  });
}

export async function listFindings(runId: string, subagentId?: string) {
  if (!runId) return [];
  return prisma.finding.findMany({
    where: { runId, ...(subagentId ? { subagentId } : {}) },
    orderBy: { createdAt: "asc" },
  });
}
