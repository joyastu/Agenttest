import { z } from "zod";
import { REPORT_MAX_WORDS } from "@/lib/runtime-config";

const evidenceSchema = z
  .object({
    result_id: z.string().min(1).optional(),
    item_index: z.number().int().min(0).optional(),
    url: z.string().min(1).optional(),
  })
  .refine((value) => Boolean(value.result_id || value.url), "Evidence needs a result_id or a url.");

const findingSchema = z.object({
  claim: z.string().min(1),
  evidence: z.array(evidenceSchema).min(1),
  confidence: z.enum(["low", "medium", "high"]),
});

export const reportSchema = z.object({
  status: z.enum(["done", "partial", "failed"]),
  summary: z.string().min(1),
  findings: z.array(findingSchema),
  gaps: z.array(z.string()),
});

export type Report = z.infer<typeof reportSchema>;

export function wordCount(text: string): number {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  return words.length;
}

export function clipWords(text: string, maxWords = REPORT_MAX_WORDS): string {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return words.slice(0, maxWords).join(" ");
}

export function parseReport(value: unknown): { report: Report } | { error: string; expected: string; example: Report } {
  const parsed = reportSchema.safeParse(value);
  if (!parsed.success) {
    return { error: "INVALID_REPORT", expected: expectedReport(), example: exampleReport() };
  }
  if (wordCount(parsed.data.summary) > REPORT_MAX_WORDS) {
    return {
      error: "INVALID_REPORT",
      expected: `summary must be at most ${REPORT_MAX_WORDS} words.`,
      example: exampleReport(),
    };
  }
  return { report: parsed.data };
}

export function exampleReport(): Report {
  return {
    status: "partial",
    summary: "One sourced claim, with the gap that is still open.",
    findings: [
      {
        claim: "The page names the current release.",
        evidence: [{ result_id: "cmxresult", item_index: 0 }],
        confidence: "medium",
      },
    ],
    gaps: ["The exact date was not in the stored result."],
  };
}

function expectedReport(): string {
  return "submit_report({ status: done|partial|failed, summary: at most 150 words, findings: [{ claim, evidence: [{ result_id?, item_index?, url? }], confidence: low|medium|high }], gaps: string[] }). Evidence needs a result_id or a url.";
}

export function reportText(report: Report): string {
  return JSON.stringify(report);
}

export function reportFromFindings(
  rows: Array<{ claim: string; evidence: unknown }>,
  reason: string,
): Report {
  const findings: Report["findings"] = [];
  for (const row of rows) {
    const evidence = evidenceSchema.array().min(1).safeParse(row.evidence);
    if (!evidence.success || !row.claim.trim()) continue;
    findings.push({ claim: row.claim.trim(), evidence: evidence.data, confidence: "low" });
  }
  const summary =
    clipWords(findings.map((item) => item.claim).join(" ")) ||
    clipWords(reason) ||
    "The researcher stopped before submit_report.";
  return {
    status: findings.length > 0 ? "partial" : "failed",
    summary,
    findings,
    gaps: [reason],
  };
}

const BRIEF_HEADINGS = ["OBJECTIVE", "OUTPUT CONTRACT", "TOOL GUIDANCE", "BOUNDARIES"];

export function briefProblems(brief: string): string | null {
  if (brief.length < 40 || brief.toLowerCase().includes("placeholder")) {
    return "Write a real brief. The task description must be at least 40 characters and must not contain placeholder.";
  }
  const missing = BRIEF_HEADINGS.filter((heading) => !new RegExp(`^${heading}:`, "im").test(brief));
  if (missing.length > 0) return `The brief must include: ${missing.join(", ")}.`;
  if (!/submit_report/i.test(brief)) return "OUTPUT CONTRACT must require submit_report.";
  return null;
}
