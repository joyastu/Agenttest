import type { StructuredToolInterface } from "@langchain/core/tools";
import { Prisma } from "@prisma/client";
import { tool } from "langchain";
import { prisma } from "@/lib/db";
import { listEntities } from "@/lib/entities";
import { toolInputSchemas } from "@/lib/tools/schemas";

const CONTENT_CHARS = 20000;
const PREVIEW_CHARS = 200;
const FULL_CHARS = 1500;
const COMPACT_CHARS = 400;

export type MemoryRow = {
  kind: string;
  subject: string | null;
  content: string;
  expiresAt: Date | null;
};

export type EntityHint = {
  type: string;
  key: string;
  label: string;
  fields: unknown;
};

export function normalizeSubject(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 200);
}

function hints(entity: EntityHint): string[] {
  const values = [entity.key, entity.label];
  if (entity.fields && typeof entity.fields === "object" && !Array.isArray(entity.fields)) {
    const record = entity.fields as Record<string, unknown>;
    for (const name of ["url", "slug", "id", "publicId"]) {
      const value = record[name];
      if (typeof value === "string") values.push(value);
    }
  }
  return values.map((value) => value.trim()).filter((value) => value.length >= 3);
}

export function subjectsInRequest(requestText: string, rows: MemoryRow[], entities: EntityHint[]): string[] | null {
  const text = requestText.toLowerCase();
  if (!text.trim()) return null;
  const matched = new Set<string>();
  const subjects = new Set<string>();
  for (const row of rows) {
    if (row.subject) subjects.add(row.subject);
  }
  for (const entity of entities) subjects.add(`${entity.type}:${entity.key}`);
  for (const subject of subjects) {
    if (text.includes(subject.toLowerCase())) matched.add(subject);
  }
  for (const entity of entities) {
    const subject = `${entity.type}:${entity.key}`;
    if (hints(entity).some((hint) => text.includes(hint.toLowerCase()))) matched.add(subject);
  }
  if (matched.size === 0) return null;
  return [...matched];
}

export function rowsForRequest(rows: MemoryRow[], requestText: string, entities: EntityHint[]): { rows: MemoryRow[]; focused: boolean } {
  const subjects = subjectsInRequest(requestText, rows, entities);
  if (!subjects) return { rows, focused: false };
  const wanted = new Set(subjects);
  return {
    rows: rows.filter((row) => row.subject == null || wanted.has(row.subject)),
    focused: true,
  };
}

function memoryLine(row: MemoryRow, chars: number, now: number): string {
  const label = row.subject ? `${row.kind} [${row.subject}]` : row.kind;
  if (row.expiresAt && row.expiresAt.getTime() <= now) return `${label}: expired`;
  return `${label}: ${row.content.replace(/\s+/g, " ").trim().slice(0, chars)}`;
}

export function formatMemoryBlock(kinds: string[], rows: MemoryRow[], focused: boolean, now = Date.now()): string {
  if (kinds.length === 0) return "";
  const lines: string[] = [];
  for (const kind of kinds) {
    const group = rows.filter((row) => row.kind === kind);
    const unscoped = group.filter((row) => row.subject == null);
    const scoped = group.filter((row) => row.subject != null);
    if (unscoped.length === 0 && scoped.length === 0) {
      lines.push(`${kind}: (none)`);
      continue;
    }
    for (const row of unscoped) lines.push(memoryLine(row, FULL_CHARS, now));
    for (const row of scoped) lines.push(memoryLine(row, focused ? FULL_CHARS : COMPACT_CHARS, now));
  }
  return `Saved memory:\n${lines.join("\n")}`;
}

function clip(value: string, max = CONTENT_CHARS): string {
  return value.length > max ? value.slice(0, max) : value;
}

async function saveMemory(
  userId: string,
  agentId: string,
  kind: string,
  subject: string | null,
  data: { content: string; expiresAt: Date | null },
) {
  const where = { userId, agentId, kind, subject };
  const existing = await prisma.agentMemory.findFirst({ where });
  if (existing) {
    return prisma.agentMemory.update({ where: { id: existing.id }, data });
  }
  try {
    return await prisma.agentMemory.create({ data: { ...where, ...data } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    const again = await prisma.agentMemory.findFirst({ where });
    if (!again) throw error;
    return prisma.agentMemory.update({ where: { id: again.id }, data });
  }
}

function failed(error: unknown): string {
  const message = error instanceof Error && error.message ? error.message : "Memory request failed.";
  return JSON.stringify({ success: false, error: message });
}

export async function listAgentSaves(userId: string, agentId: string) {
  const now = Date.now();
  const [memories, outputs] = await Promise.all([
    prisma.agentMemory.findMany({
      where: { userId, agentId },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.output.findMany({
      where: { userId, agentId },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
  ]);
  return {
    memories: memories.map((row) => ({
      id: row.id,
      kind: row.kind,
      subject: row.subject,
      content: row.content,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
      expired: Boolean(row.expiresAt && row.expiresAt.getTime() <= now),
    })),
    outputs: outputs.map((row) => ({
      id: row.id,
      type: row.type,
      content: row.content,
      externalId: row.externalId,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function preloadMemory(
  userId: string,
  agentId: string,
  kinds: string[],
  request?: { text?: string; entityTypes?: string[] },
): Promise<string> {
  if (kinds.length === 0) return "";
  const rows = await prisma.agentMemory.findMany({
    where: { userId, agentId, kind: { in: kinds } },
    orderBy: { updatedAt: "desc" },
  });
  const entityTypes = request?.entityTypes ?? [];
  const entities = entityTypes.length > 0 ? await listEntities(userId, entityTypes) : [];
  const selected = rowsForRequest(rows, request?.text ?? "", entities);
  return formatMemoryBlock(kinds, selected.rows, selected.focused);
}

export function memoryTools(userId: string, agentId: string): StructuredToolInterface[] {
  const read = tool(
    async ({ kind, subject }) => {
      try {
        const key = normalizeSubject(subject);
        if (key) {
          const row = await prisma.agentMemory.findUnique({
            where: { agentId_userId_kind_subject: { agentId, userId, kind, subject: key } },
          });
          if (!row || (row.expiresAt && row.expiresAt.getTime() <= Date.now())) {
            return JSON.stringify({ success: true, kind, subject: key, content: "" });
          }
          return JSON.stringify({
            success: true,
            kind,
            subject: key,
            content: row.content,
            expiresAt: row.expiresAt?.toISOString() ?? null,
            updatedAt: row.updatedAt.toISOString(),
          });
        }
        const rows = await prisma.agentMemory.findMany({
          where: { userId, agentId, kind },
          orderBy: { updatedAt: "desc" },
        });
        const general = rows.find((row) => row.subject == null);
        const expired = Boolean(general?.expiresAt && general.expiresAt.getTime() <= Date.now());
        return JSON.stringify({
          success: true,
          kind,
          subject: null,
          content: !general || expired ? "" : general.content,
          expiresAt: general?.expiresAt?.toISOString() ?? null,
          updatedAt: general?.updatedAt.toISOString() ?? null,
          subjects: rows.flatMap((row) => (row.subject ? [row.subject] : [])),
        });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "memory_read",
      description:
        "Read saved memory of one kind. Pass subject as an entity key such as linkedin_org:101235386. Omit subject to read memory that is not tied to one entity. Expired memory comes back empty.",
      schema: toolInputSchemas.memory_read,
    },
  );

  const write = tool(
    async ({ kind, content, ttlDays, subject }) => {
      try {
        const key = normalizeSubject(subject);
        const days = typeof ttlDays === "number" && ttlDays > 0 ? ttlDays : 0;
        const expiresAt = days > 0 ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;
        const row = await saveMemory(userId, agentId, kind, key, { content: clip(content), expiresAt });
        return JSON.stringify({
          success: true,
          id: row.id,
          kind,
          subject: key,
          expiresAt: expiresAt?.toISOString() ?? null,
        });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "memory_write",
      description:
        "Save memory for this agent and user. Pass subject to store it for one entity key, such as linkedin_org:101235386. The same kind and subject is replaced. ttlDays above 0 sets an expiry. Omit it to keep the memory.",
      schema: toolInputSchemas.memory_write,
    },
  );

  const recent = tool(
    async ({ type, limit }) => {
      try {
        const take = Math.min(20, Math.max(1, limit ?? 5));
        const rows = await prisma.output.findMany({
          where: { userId, agentId, ...(type ? { type } : {}) },
          orderBy: { createdAt: "desc" },
          take,
        });
        return JSON.stringify({
          success: true,
          outputs: rows.map((row) => ({
            id: row.id,
            type: row.type,
            content: row.content.slice(0, PREVIEW_CHARS),
            externalId: row.externalId,
            metrics: row.metrics,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
          })),
        });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "outputs_recent",
      description: "List recent outputs for this agent. Pass type to filter, and limit up to 20.",
      schema: toolInputSchemas.outputs_recent,
    },
  );

  const save = tool(
    async ({ type, content, externalId }) => {
      try {
        const row = await prisma.output.create({
          data: {
            userId,
            agentId,
            type,
            content: clip(content),
            externalId: externalId ?? "",
          },
        });
        return JSON.stringify({ success: true, id: row.id, type });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "output_save",
      description: "Save an output. externalId is the id in another system, when there is one.",
      schema: toolInputSchemas.output_save,
    },
  );

  const update = tool(
    async ({ id, metrics }) => {
      try {
        const row = await prisma.output.findFirst({ where: { id, userId, agentId } });
        if (!row) return JSON.stringify({ success: false, error: "Output not found." });
        const current =
          row.metrics && typeof row.metrics === "object" && !Array.isArray(row.metrics)
            ? (row.metrics as Record<string, unknown>)
            : {};
        const saved = await prisma.output.update({
          where: { id: row.id },
          data: { metrics: { ...current, ...metrics } as Prisma.InputJsonValue },
        });
        return JSON.stringify({ success: true, id: saved.id, metrics: saved.metrics });
      } catch (error) {
        return failed(error);
      }
    },
    {
      name: "output_update_metrics",
      description: "Merge a metrics object onto one saved output.",
      schema: toolInputSchemas.output_update_metrics,
    },
  );

  return [read, write, recent, save, update];
}
