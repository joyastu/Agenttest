import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { createMiddleware } from "langchain";
import { z } from "zod";
import { currentSubagentId, listFindings, subagentScope } from "@/lib/findings";
import { exampleReport, parseReport, reportFromFindings, reportText } from "@/lib/reports";

const NUDGE = `REPORT_NEEDED: Call submit_report now. status is done, partial, or failed. summary is at most 150 words. findings is a list of {claim, evidence, confidence}. evidence items need result_id or url. gaps is a list of strings. Example: ${JSON.stringify(exampleReport())}`;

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

function validReportMessage(message: unknown): boolean {
  if (!ToolMessage.isInstance(message) || message.name !== "submit_report") return false;
  try {
    const parsed = JSON.parse(textOf(message.content)) as unknown;
    return "report" in parseReport(parsed);
  } catch {
    return false;
  }
}

export function taskScopeMiddleware() {
  return createMiddleware({
    name: "taskScope",
    wrapToolCall: (request, handler) => {
      if (request.toolCall.name !== "task") return handler(request);
      const id = request.toolCall.id || "subagent";
      return subagentScope.run({ id }, () => handler(request));
    },
  });
}

export function subagentReportMiddleware(maxCalls: number) {
  const cap = maxCalls > 0 ? maxCalls : 5;
  return createMiddleware({
    name: "subagentReport",
    stateSchema: z.object({
      researcherModelCalls: z.number().default(0),
    }),
    beforeModel: {
      canJumpTo: ["end"],
      hook: async (state, runtime) => {
        const last = state.messages.at(-1);
        if (validReportMessage(last)) return { jumpTo: "end" as const };
        if (state.researcherModelCalls < cap) return;
        console.warn(`[chat] WARN step budget hit: researcher reached ${cap} model calls`);
        const report = await reportForStop(runtime, "Stopped at the model-call limit before submit_report.");
        return { jumpTo: "end" as const, messages: [new AIMessage(report)] };
      },
    },
    afterModel: {
      canJumpTo: ["model", "end"],
      hook: async (state, runtime) => {
        const calls = state.researcherModelCalls + 1;
        const last = state.messages.at(-1);
        if (!AIMessage.isInstance(last) || (last.tool_calls?.length ?? 0) > 0) {
          return { researcherModelCalls: calls };
        }
        if (state.messages.some((message) => validReportMessage(message))) {
          return { researcherModelCalls: calls, jumpTo: "end" as const };
        }
        const asked = state.messages.some(
          (message) => HumanMessage.isInstance(message) && textOf(message.content).startsWith("REPORT_NEEDED:"),
        );
        if (!asked && calls < cap) {
          return { researcherModelCalls: calls, jumpTo: "model" as const, messages: [new HumanMessage(NUDGE)] };
        }
        const report = await reportForStop(runtime, "The researcher ended without a valid submit_report.");
        return { researcherModelCalls: calls, jumpTo: "end" as const, messages: [new AIMessage(report)] };
      },
    },
    afterAgent: () => ({ researcherModelCalls: 0 }),
  });
}

async function reportForStop(
  runtime: { configurable?: { thread_id?: string; [key: string]: unknown } },
  reason: string,
): Promise<string> {
  const runId = typeof runtime.configurable?.runId === "string" ? runtime.configurable.runId : "";
  try {
    const rows = await listFindings(runId, currentSubagentId());
    return reportText(reportFromFindings(rows, reason));
  } catch (error) {
    console.error("[report] could not load findings", error instanceof Error ? error.message : "error");
    return reportText(reportFromFindings([], reason));
  }
}
