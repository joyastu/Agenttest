import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage, type BaseMessage } from "@langchain/core/messages";
import test from "node:test";
import { contextClearEdit } from "../../lib/clear-results";
import { CONTEXT_CLEAR_TRIGGER_TOKENS } from "../../lib/runtime-config";
import { briefProblems, exampleReport, parseReport, reportFromFindings, wordCount } from "../../lib/reports";
import { flagUncitedNumbers, isFinalResearchTurn, storeCorrection } from "../../lib/verify-answer";

test("a report over 150 words is rejected and a valid one is kept", () => {
  const example = exampleReport();
  assert.equal("report" in parseReport(example), true);
  const long = { ...example, summary: Array.from({ length: 151 }, () => "word").join(" ") };
  const rejected = parseReport(long);
  assert.equal("error" in rejected && rejected.error, "INVALID_REPORT");
  assert.equal(wordCount(long.summary), 151);
});

test("a missing report is rebuilt from findings and is never empty", () => {
  const report = reportFromFindings(
    [{ claim: "The release is 22.", evidence: [{ result_id: "cmxresult", item_index: 0 }] }],
    "The researcher ended without a valid submit_report.",
  );
  assert.equal(report.status, "partial");
  assert.equal(report.findings.length, 1);
  assert.ok(report.summary.length > 0);
  const empty = reportFromFindings([], "The researcher ended without a valid submit_report.");
  assert.equal(empty.status, "failed");
  assert.ok(empty.summary.length > 0);
  assert.deepEqual(empty.gaps, ["The researcher ended without a valid submit_report."]);
});

test("a brief must name the report contract", () => {
  const brief = [
    "OBJECTIVE: Compare the two current stable releases and say which is newer.",
    "OUTPUT CONTRACT: finish only by calling submit_report.",
    "TOOL GUIDANCE: use the web.",
    "BOUNDARIES: do not draft a post.",
  ].join("\n");
  assert.equal(briefProblems(brief), null);
  assert.match(briefProblems("OBJECTIVE: this brief is long enough but incomplete for the contract.") ?? "", /OUTPUT CONTRACT/);
  assert.match(briefProblems("placeholder brief that is definitely longer than forty characters.") ?? "", /placeholder/);
});

function toolPair(id: string, name: string, content: string, args: Record<string, unknown> = { query: id }): BaseMessage[] {
  return [
    new AIMessage({ content: "", tool_calls: [{ id, name, args }] }),
    new ToolMessage({ content, tool_call_id: id, name, id: `tool-${id}` }),
  ];
}

function tokensOf(messages: BaseMessage[]): number {
  return messages.reduce((sum, message) => {
    const text = typeof message.content === "string" ? message.content : "";
    return sum + Math.ceil(text.length / 4);
  }, 0);
}

test("tool results stay under 30k tokens and clear in one large slice above it", async () => {
  const edit = contextClearEdit();
  const small = [
    new HumanMessage("question"),
    ...toolPair("a", "web_search", "one"),
    ...toolPair("b", "web_search", "two"),
    ...toolPair("c", "fetch_page", "three"),
    ...toolPair("d", "web_search", "four"),
  ];
  await edit.apply({
    messages: small,
    countTokens: async () => CONTEXT_CLEAR_TRIGGER_TOKENS - 1,
    model: {} as never,
  });
  assert.equal(small.filter((message) => ToolMessage.isInstance(message)).every((message) => message.content !== "[cleared]"), true);

  const bulky = "x".repeat(40_000);
  const large = [
    new HumanMessage("question"),
    ...toolPair("old-1", "web_search", bulky, { query: "keep-me" }),
    ...toolPair("old-2", "web_search", bulky),
    ...toolPair("report", "submit_report", bulky),
    ...toolPair("keep-1", "web_search", "recent-1"),
    ...toolPair("keep-2", "fetch_page", "recent-2"),
    ...toolPair("keep-3", "web_search", "recent-3"),
  ];
  await edit.apply({ messages: large, countTokens: tokensOf, model: {} as never });
  const tools = large.filter((message) => ToolMessage.isInstance(message));
  assert.equal(tools[0]?.content, "[cleared]");
  assert.equal(tools[1]?.content, "[cleared]");
  assert.equal(tools[2]?.content, bulky);
  assert.equal(tools[3]?.content, "recent-1");
  assert.equal(tools[4]?.content, "recent-2");
  assert.equal(tools[5]?.content, "recent-3");
  const firstCall = large.find((message) => AIMessage.isInstance(message) && message.tool_calls?.[0]?.id === "old-1");
  assert.equal(AIMessage.isInstance(firstCall) && firstCall.tool_calls?.[0]?.args.query, "keep-me");
});

test("a no-data answer is corrected when the store has items, and numbers need a citation", () => {
  const correction = storeCorrection("No posts found for that page.", [
    { id: "cmxresult", tool: "apify.linkedin-profile-posts", itemCount: 3 },
  ]);
  assert.equal(correction, "Stored results exist: cmxresult 3. Re-check before answering.");
  assert.equal(storeCorrection("No posts found.", [{ id: "cmxresult", tool: "web_search", itemCount: 0 }]), null);
  const flagged = flagUncitedNumbers("The release has 22 fixes.\nSee cmxresult for the date.", ["cmxresult"]);
  assert.match(flagged, /22 fixes\. \[unverified\]/);
  assert.match(flagged, /See cmxresult for the date\./);
  assert.doesNotMatch(flagged.split("\n")[1] ?? "", /unverified/);
  const draft = flagUncitedNumbers(
    "The page lists 22 fixes.\n\nVariant A:\nWe shipped 3 fixes today.\n\nSubject: Notes\nPlease review the 2 open items.\n\n✅ The count is sourced — met",
    ["cmxresult"],
  );
  assert.match(draft, /22 fixes\. \[unverified\]/);
  assert.match(draft, /We shipped 3 fixes today\./);
  assert.doesNotMatch(draft, /3 fixes today\. \[unverified\]/);
  assert.match(draft, /Please review the 2 open items\./);
  assert.doesNotMatch(draft, /2 open items\. \[unverified\]/);
  assert.equal(isFinalResearchTurn(["write_todos"]), true);
  assert.equal(isFinalResearchTurn([]), true);
  assert.equal(isFinalResearchTurn(["write_todos", "linkedin_create_member_post"]), false);
  assert.equal(isFinalResearchTurn(["GMAIL_SEND_EMAIL"]), false);
});
