import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { createMiddleware } from "langchain";
import { z } from "zod";
import { listFindings } from "@/lib/findings";
import { listRunResults } from "@/lib/tool-results";
import { analysisExcerpt, flagUncitedNumbers, isFinalResearchTurn, storeCorrection } from "@/lib/verify-answer";

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) => {
      if (!block || typeof block !== "object" || !("text" in block)) return "";
      return typeof block.text === "string" ? block.text : "";
    })
    .join("");
}

function configString(runtime: { configurable?: Record<string, unknown> }, key: string): string {
  const value = runtime.configurable?.[key];
  return typeof value === "string" ? value : "";
}

function refsFrom(rows: Array<{ id: string }>, findings: Array<{ evidence: unknown }>): string[] {
  const refs = rows.map((row) => row.id);
  for (const finding of findings) {
    if (!Array.isArray(finding.evidence)) continue;
    for (const item of finding.evidence) {
      if (!item || typeof item !== "object") continue;
      const record = item as { result_id?: unknown; url?: unknown };
      if (typeof record.result_id === "string") refs.push(record.result_id);
      if (typeof record.url === "string") refs.push(record.url);
    }
  }
  return refs;
}

export function answerGuardMiddleware() {
  return createMiddleware({
    name: "answerGuard",
    stateSchema: z.object({
      answerNudged: z.boolean().default(false),
    }),
    afterModel: {
      canJumpTo: ["model"],
      hook: async (state, runtime) => {
        const last = state.messages.at(-1);
        if (!AIMessage.isInstance(last)) return;
        const toolNames = (last.tool_calls ?? []).map((call) => call.name);
        if (!isFinalResearchTurn(toolNames)) return;
        const text = textOf(last.content).trim();
        if (!text) return;
        const userId = configString(runtime, "userId");
        const runId = configString(runtime, "runId");
        const rows = await listRunResults(userId, runId);
        const correction = storeCorrection(analysisExcerpt(text), rows);
        if (correction && !state.answerNudged && !text.includes("Stored results exist:")) {
          return { answerNudged: true, jumpTo: "model" as const, messages: [new HumanMessage(correction)] };
        }
        const findings = await listFindings(runId);
        if (findings.length === 0) return;
        const flagged = flagUncitedNumbers(text, refsFrom(rows, findings));
        if (flagged === text) return;
        return {
          messages: [
            new AIMessage({
              content: flagged,
              id: last.id,
              tool_calls: last.tool_calls,
              name: last.name,
            }),
          ],
        };
      },
    },
  });
}
