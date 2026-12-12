import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AIMessage, ToolMessage, type BaseMessage } from "@langchain/core/messages";
import { copyTemplate, listForUser, type SavedAgent } from "@/lib/agents";
import { createSearchBudget, getAgent, subagentModelId } from "@/lib/agent";
import { createDataBudget } from "@/lib/apialt";
import { knownEntitiesBlock } from "@/lib/entities";
import { beginMeter, type EvalMeter } from "@/lib/eval-meter";
import { beginTurnPhases, phaseSnapshot } from "@/lib/phases";
import { memoryTools, preloadMemory } from "@/lib/tools/memory";
import { entityTypesFor, needsApproval } from "@/lib/tools/registry";
import { resolveTools } from "@/lib/tools/resolve";
import { tasks, type EvalOutcome, type EvalTask } from "@/evals/tasks";

const EVAL_USER = "eval";
const TASK_MS = 150_000;

function loadEnv() {
  let text = "";
  try {
    text = readFileSync(join(process.cwd(), ".env"), "utf8");
  } catch {
    return;
  }
  for (const line of text.split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function safeError(error: unknown): string {
  const message = error instanceof Error ? error.message : "error";
  return message
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "postgres://redacted")
    .replace(/https?:\/\/\S+/gi, "https://redacted")
    .replace(/\bsk-[A-Za-z0-9_-]+\b/g, "sk-redacted")
    .slice(0, 300);
}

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

function readTranscript(messages: BaseMessage[]): EvalOutcome & { llmCalls: number; inputTokens: number; outputTokens: number } {
  const toolNames: string[] = [];
  const toolTexts: string[] = [];
  let llmCalls = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let text = "";
  for (const message of messages) {
    if (AIMessage.isInstance(message)) {
      llmCalls += 1;
      inputTokens += message.usage_metadata?.input_tokens ?? 0;
      outputTokens += message.usage_metadata?.output_tokens ?? 0;
      for (const call of message.tool_calls ?? []) toolNames.push(call.name);
      if ((message.tool_calls?.length ?? 0) === 0) {
        const body = textOf(message.content).trim();
        if (body) text = body;
      }
    }
    if (ToolMessage.isInstance(message)) toolTexts.push(textOf(message.content));
  }
  return {
    text,
    toolNames,
    toolTexts,
    invalidParams: toolTexts.filter((item) => item.includes("INVALID_PARAMS")).length,
    llmCalls,
    inputTokens,
    outputTokens,
  };
}

async function openAgent(agent: SavedAgent, requestText: string, modelId: string) {
  const callbackUrl = "http://localhost:3001/connections";
  const parent = await resolveTools(EVAL_USER, agent.allowedTools, callbackUrl, { dataCategories: agent.dataCategories });
  const memory = memoryTools(EVAL_USER, agent.id);
  const subagents = [];
  const subNotes: string[] = [];
  for (const sub of agent.subagents) {
    const resolved = await resolveTools(EVAL_USER, sub.allowedTools, callbackUrl, {
      connect: false,
      dataCategories: agent.dataCategories,
    });
    subNotes.push(...resolved.notes);
    subagents.push({
      name: sub.name,
      description: sub.description,
      instructions: sub.instructions,
      tools: resolved.tools,
      model: sub.model || subagentModelId(modelId),
      maxModelCalls: sub.budgets.maxModelCalls,
      approvalTools: resolved.approvalTools,
    });
  }
  const entityTypes = entityTypesFor([...agent.allowedTools, ...agent.subagents.flatMap((sub) => sub.allowedTools)]);
  return getAgent(modelId, {
    userId: EVAL_USER,
    agentId: agent.id,
    instructions: agent.instructions,
    memoryBlock: await preloadMemory(EVAL_USER, agent.id, agent.memoryKinds, { text: requestText, entityTypes }),
    tools: [...parent.tools, ...memory],
    subagents,
    approvalTools: [...parent.approvalTools, ...memory.filter((item) => needsApproval(item.name)).map((item) => item.name)],
    connected: parent.connected,
    missing: parent.missing,
    notes: [...new Set([...parent.notes, ...subNotes])],
    entitiesBlock: await knownEntitiesBlock(EVAL_USER, entityTypes),
    maxSearches: agent.budgets.maxSearches,
    maxSubagents: agent.budgets.maxSubagents,
  });
}

async function runTask(task: EvalTask, agent: SavedAgent) {
  const started = performance.now();
  beginTurnPhases();
  const meter = beginMeter();
  const threadId = `eval-${task.id}-${randomUUID()}`;
  const runId = randomUUID();
  let outcome: EvalOutcome = { text: "", toolNames: [], toolTexts: [], invalidParams: 0 };
  let transcript = { llmCalls: 0, inputTokens: 0, outputTokens: 0 };
  let error = "";
  try {
    const built = await openAgent(agent, task.prompt, agent.model);
    const config = {
      durability: "exit" as const,
      recursionLimit: 30,
      signal: AbortSignal.timeout(TASK_MS),
      configurable: {
        __pregel_durability: "exit",
        thread_id: threadId,
        userId: EVAL_USER,
        chatId: threadId,
        runId,
        dataCategories: agent.dataCategories,
        searchBudget: createSearchBudget({
          maxSearches: agent.budgets.maxSearches,
          maxSubagents: agent.budgets.maxSubagents,
          maxToolCallsPerResearcher: agent.budgets.maxToolCallsPerResearcher,
        }),
        dataBudget: createDataBudget(agent.budgets.maxDataCalls),
      },
    };
    let messages: BaseMessage[] = [];
    try {
      const result = await built.invoke({ messages: [{ role: "user", content: task.prompt }] }, config);
      messages = (result.messages ?? []) as BaseMessage[];
    } catch (invokeError) {
      error = safeError(invokeError);
      const state = await built.getState({ configurable: { thread_id: threadId } });
      const values = state.values as { messages?: BaseMessage[] };
      messages = values.messages ?? [];
    }
    const read = readTranscript(messages);
    outcome = read;
    transcript = read;
  } catch (setupError) {
    error = safeError(setupError);
  }
  const phases = phaseSnapshot();
  const llmCalls = Math.max(meter.llmCalls, transcript.llmCalls);
  const toolCalls = Math.max(meter.toolCalls, outcome.toolNames.length);
  const invalidParams = Math.max(meter.invalidParams, outcome.invalidParams);
  const inputTokens = Math.max(meter.inputTokens, transcript.inputTokens);
  const outputTokens = Math.max(meter.outputTokens, transcript.outputTokens);
  const success = error.includes("timeout") ? false : task.check({ ...outcome, invalidParams });
  return {
    id: task.id,
    agent: task.agent,
    success,
    llmCalls,
    toolCalls,
    invalidParams,
    inputTokens,
    outputTokens,
    costUsd: Number(meter.costUsd.toFixed(4)),
    phases,
    ms: Math.round(performance.now() - started),
    error,
  };
}

function printTable(rows: Array<{ id: string; success: boolean; llmCalls: number; toolCalls: number; invalidParams: number; inputTokens: number; outputTokens: number; costUsd: number; ms: number }>) {
  const header = ["task", "ok", "llm", "tools", "invalid", "tokens", "cost", "ms"];
  const body = rows.map((row) => [
    row.id,
    row.success ? "yes" : "no",
    String(row.llmCalls),
    String(row.toolCalls),
    String(row.invalidParams),
    String(row.inputTokens + row.outputTokens),
    row.costUsd.toFixed(4),
    String(row.ms),
  ]);
  const widths = header.map((cell, index) => Math.max(cell.length, ...body.map((line) => line[index]?.length ?? 0)));
  const format = (cells: string[]) => cells.map((cell, index) => cell.padEnd(widths[index] ?? 0)).join("  ");
  console.log(format(header));
  for (const line of body) console.log(format(line));
  const passed = rows.filter((row) => row.success).length;
  console.log(`${passed}/${rows.length} passed`);
}

async function main() {
  loadEnv();
  const listed = await listForUser(EVAL_USER);
  const byName = new Map<string, SavedAgent>();
  for (const template of listed.templates) {
    byName.set(template.name, await copyTemplate(EVAL_USER, template.id));
  }
  const rows = [];
  for (const task of tasks) {
    const agent = byName.get(task.agent);
    if (!agent) {
      rows.push({
        id: task.id,
        agent: task.agent,
        success: false,
        llmCalls: 0,
        toolCalls: 0,
        invalidParams: 0,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        phases: { db: 0, llm: 0, tools: 0, checkpointer: 0 },
        ms: 0,
        error: "agent missing",
      });
      continue;
    }
    console.log(`running ${task.id}`);
    rows.push(await runTask(task, agent));
  }
  mkdirSync(join(process.cwd(), "evals", "out"), { recursive: true });
  writeFileSync(join(process.cwd(), "evals", "out", "latest.json"), JSON.stringify({ at: new Date().toISOString(), rows }, null, 2));
  printTable(rows);
}

void main().catch((error) => {
  console.error(safeError(error));
  process.exitCode = 1;
});

export type { EvalMeter };
