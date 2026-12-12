import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Agent } from "@prisma/client";
import { prisma } from "@/lib/db";

export type Budgets = {
  maxSearches: number;
  maxSubagents: number;
  maxCostUsdPerRun: number;
  maxDataCalls: number;
  maxToolCallsPerResearcher: number;
};

export type SubagentConfig = {
  name: string;
  description: string;
  instructions: string;
  allowedTools: string[];
  model: string;
  budgets: { maxModelCalls: number };
};

export type SavedAgent = {
  id: string;
  userId: string;
  name: string;
  description: string;
  instructions: string;
  model: string;
  allowedTools: string[];
  subagents: SubagentConfig[];
  memoryKinds: string[];
  outputTypes: string[];
  budgets: Budgets;
  dataCategories: string[];
  isTemplate: boolean;
};

const TEMPLATE_USER = "template";
const SEED_FILES = ["general-assistant.json", "market-research.json", "linkedin-growth.json"];

function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function numberFrom(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim() !== "");
}

export function readBudgets(value: unknown): Budgets {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    maxSearches: numberFrom(record.maxSearches, envInt("MAX_SEARCHES_PER_TURN", 15)),
    maxSubagents: numberFrom(record.maxSubagents, 3),
    maxCostUsdPerRun: numberFrom(record.maxCostUsdPerRun, 1),
    maxDataCalls: numberFrom(record.maxDataCalls, envInt("APIALT_MAX_CALLS_PER_RUN", 8)),
    maxToolCallsPerResearcher: numberFrom(
      record.maxToolCallsPerResearcher,
      envInt("MAX_TOOL_CALLS_PER_RESEARCHER", 6),
    ),
  };
}

function readSubagentBudgets(value: unknown): SubagentConfig["budgets"] {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    maxModelCalls: numberFrom(record.maxModelCalls, 5),
  };
}

export function readSubagents(value: unknown): SubagentConfig[] {
  if (!Array.isArray(value)) return [];
  const configs: SubagentConfig[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.name !== "string" || record.name.trim() === "") continue;
    configs.push({
      name: record.name,
      description: typeof record.description === "string" ? record.description : "",
      instructions: typeof record.instructions === "string" ? record.instructions : "",
      allowedTools: stringList(record.allowedTools),
      model: typeof record.model === "string" ? record.model : "",
      budgets: readSubagentBudgets(record.budgets),
    });
  }
  return configs;
}

function toSaved(row: Agent): SavedAgent {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    description: row.description,
    instructions: row.instructions,
    model: row.model,
    allowedTools: row.allowedTools,
    subagents: readSubagents(row.subagents),
    memoryKinds: row.memoryKinds,
    outputTypes: row.outputTypes,
    budgets: readBudgets(row.budgets),
    dataCategories: row.dataCategories,
    isTemplate: row.isTemplate,
  };
}

function seedText(file: string | undefined, inline: unknown): string {
  if (typeof file === "string" && file.trim() !== "") {
    return readFileSync(join(process.cwd(), "agents", file), "utf8").trim();
  }
  return typeof inline === "string" ? inline.trim() : "";
}

function loadSeed(file: string): SavedAgent {
  const raw = JSON.parse(readFileSync(join(process.cwd(), "agents", file), "utf8")) as Record<string, unknown>;
  const model = process.env.OPENROUTER_MODEL?.trim() || "anthropic/claude-haiku-4.5";
  const subagents = readSubagents(raw.subagents).map((sub, index) => {
    const source = Array.isArray(raw.subagents) ? (raw.subagents[index] as Record<string, unknown>) : {};
    return {
      ...sub,
      instructions: seedText(
        typeof source.instructionsFile === "string" ? source.instructionsFile : undefined,
        source.instructions,
      ),
    };
  });
  return {
    id: "",
    userId: TEMPLATE_USER,
    name: String(raw.name ?? ""),
    description: typeof raw.description === "string" ? raw.description : "",
    instructions: seedText(typeof raw.instructionsFile === "string" ? raw.instructionsFile : undefined, raw.instructions),
    model,
    allowedTools: stringList(raw.allowedTools),
    subagents,
    memoryKinds: stringList(raw.memoryKinds),
    outputTypes: stringList(raw.outputTypes),
    budgets: readBudgets(raw.budgets),
    dataCategories: stringList(raw.dataCategories),
    isTemplate: true,
  };
}

function templateData(template: SavedAgent) {
  return {
    userId: TEMPLATE_USER,
    name: template.name,
    description: template.description,
    instructions: template.instructions,
    model: template.model,
    allowedTools: template.allowedTools,
    subagents: template.subagents,
    memoryKinds: template.memoryKinds,
    outputTypes: template.outputTypes,
    budgets: template.budgets,
    dataCategories: template.dataCategories,
    isTemplate: true,
  };
}

function sameTemplate(row: Agent, template: SavedAgent): boolean {
  const saved = toSaved(row);
  return (
    saved.description === template.description &&
    saved.instructions === template.instructions &&
    saved.model === template.model &&
    JSON.stringify(saved.allowedTools) === JSON.stringify(template.allowedTools) &&
    JSON.stringify(saved.subagents) === JSON.stringify(template.subagents) &&
    JSON.stringify(saved.memoryKinds) === JSON.stringify(template.memoryKinds) &&
    JSON.stringify(saved.outputTypes) === JSON.stringify(template.outputTypes) &&
    JSON.stringify(saved.budgets) === JSON.stringify(template.budgets) &&
    JSON.stringify(saved.dataCategories) === JSON.stringify(template.dataCategories)
  );
}

export async function ensureTemplates(): Promise<void> {
  const seeds = SEED_FILES.map(loadSeed);
  const names = new Set(seeds.map((template) => template.name));
  const existing = await prisma.agent.findMany({ where: { isTemplate: true } });
  const byName = new Map(existing.map((row) => [row.name, row]));
  const changed = seeds.filter((template) => {
    const row = byName.get(template.name);
    return !row || !sameTemplate(row, template);
  });
  const stale = existing.filter((row) => !names.has(row.name)).map((row) => row.id);
  if (changed.length === 0 && stale.length === 0) return;
  await prisma.$transaction(async (tx) => {
    for (const template of changed) {
      const row = byName.get(template.name);
      const data = templateData(template);
      if (row) {
        await tx.agent.update({ where: { id: row.id }, data });
      } else {
        await tx.agent.create({ data });
      }
      await tx.agent.updateMany({
        where: { isTemplate: false, name: template.name },
        data: {
          description: template.description,
          instructions: template.instructions,
          allowedTools: template.allowedTools,
          subagents: template.subagents,
          memoryKinds: template.memoryKinds,
          outputTypes: template.outputTypes,
          budgets: template.budgets,
          dataCategories: template.dataCategories,
        },
      });
    }
    if (stale.length > 0) {
      await tx.agent.deleteMany({ where: { id: { in: stale } } });
    }
  });
}

export async function listForUser(userId: string): Promise<{ agents: SavedAgent[]; templates: SavedAgent[] }> {
  await ensureTemplates();
  const [templateRows, agentRows] = await Promise.all([
    prisma.agent.findMany({ where: { isTemplate: true }, orderBy: { createdAt: "asc" } }),
    prisma.agent.findMany({
      where: { userId, isTemplate: false },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const templates = templateRows.map(toSaved);
  let agents = agentRows.map(toSaved);
  if (!agents.some((agent) => agent.name === "General Assistant")) {
    const general = templates.find((agent) => agent.name === "General Assistant");
    if (general) {
      const copy = await copyTemplate(userId, general.id);
      agents = [copy, ...agents.filter((agent) => agent.id !== copy.id)];
    }
  }
  return { agents, templates };
}

export async function copyTemplate(userId: string, templateId: string): Promise<SavedAgent> {
  const template = await prisma.agent.findFirst({ where: { id: templateId, isTemplate: true } });
  if (!template) throw new Error("Unknown template.");
  const existing = await prisma.agent.findFirst({
    where: { userId, isTemplate: false, name: template.name },
  });
  if (existing) return toSaved(existing);
  const saved = toSaved(template);
  const created = await prisma.agent.create({
    data: {
      userId,
      name: saved.name,
      description: saved.description,
      instructions: saved.instructions,
      model: saved.model,
      allowedTools: saved.allowedTools,
      subagents: saved.subagents,
      memoryKinds: saved.memoryKinds,
      outputTypes: saved.outputTypes,
      budgets: saved.budgets,
      dataCategories: saved.dataCategories,
      isTemplate: false,
    },
  });
  return toSaved(created);
}

export async function getOwnedAgent(userId: string, agentId: string): Promise<SavedAgent | null> {
  const row = await prisma.agent.findFirst({
    where: { id: agentId, userId, isTemplate: false },
  });
  return row ? toSaved(row) : null;
}

export function publicAgent(agent: SavedAgent) {
  return {
    id: agent.id,
    name: agent.name,
    description: agent.description,
    instructions: agent.instructions,
    model: agent.model,
    allowedTools: agent.allowedTools,
    subagents: agent.subagents,
    memoryKinds: agent.memoryKinds,
    outputTypes: agent.outputTypes,
    budgets: agent.budgets,
    dataCategories: agent.dataCategories,
    isTemplate: agent.isTemplate,
  };
}
