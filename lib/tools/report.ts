import type { StructuredToolInterface } from "@langchain/core/tools";
import { tool } from "langchain";
import { z } from "zod";
import { currentRunId, currentSubagentId, saveFinding } from "@/lib/findings";
import { exampleReport, parseReport, reportText } from "@/lib/reports";

const evidenceInput = z.object({
  result_id: z.string().min(1).optional().describe("Stored result id. Example: cmxresult."),
  item_index: z.number().int().min(0).optional().describe("Item index in that result. Example: 0."),
  url: z.string().min(1).optional().describe("Source URL. Example: https://example.com."),
});

export function reportTools(): StructuredToolInterface[] {
  const add = tool(
    async ({ claim, evidence }, config) => {
      const parsed = evidenceInput.array().min(1).safeParse(evidence);
      if (!parsed.success || !parsed.data.some((item) => item.result_id || item.url)) {
        return JSON.stringify({
          error: "INVALID_PARAMS",
          expected: "evidence needs at least one object with result_id or url.",
          example: exampleReport().findings[0],
        });
      }
      await saveFinding({
        runId: currentRunId(config),
        subagentId: currentSubagentId(config),
        claim,
        evidence: parsed.data,
      });
      return JSON.stringify({ success: true, claim });
    },
    {
      name: "findings_add",
      description:
        "Save one finding before you finish. claim is one sentence. evidence is a list of {result_id, item_index} or {url}. Call this as you read results, then finish with submit_report.",
      schema: z.object({
        claim: z.string().min(1).describe("One sentence the evidence supports. Example: The page names the current release."),
        evidence: z
          .array(evidenceInput)
          .min(1)
          .describe('Evidence for the claim. Example: [{"result_id":"cmxresult","item_index":0}].'),
      }),
    },
  );

  const submit = tool(
    async (args) => {
      const parsed = parseReport(args);
      if ("error" in parsed) return JSON.stringify(parsed);
      return reportText(parsed.report);
    },
    {
      name: "submit_report",
      description:
        "Finish the task. status is done, partial, or failed. summary is at most 150 words. findings cite result_id or url. gaps lists what is still missing. This is the only way to finish.",
      schema: z.object({
        status: z.enum(["done", "partial", "failed"]).describe("done, partial, or failed. Example: partial."),
        summary: z.string().min(1).describe("At most 150 words. Example: One sourced claim, with the gap that is still open."),
        findings: z
          .array(
            z.object({
              claim: z.string().min(1).describe("The claim. Example: The page names the current release."),
              evidence: z
                .array(evidenceInput)
                .min(1)
                .describe('result_id or url. Example: [{"result_id":"cmxresult","item_index":0}].'),
              confidence: z.enum(["low", "medium", "high"]).describe("low, medium, or high. Example: medium."),
            }),
          )
          .describe("Claims with evidence. Use an empty list when status is failed and nothing was found."),
        gaps: z.array(z.string()).describe('What is still missing. Example: ["The exact date was not in the stored result."].'),
      }),
    },
  );

  return [add, submit];
}
