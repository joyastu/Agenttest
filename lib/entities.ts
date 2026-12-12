import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { KnownOrganization, NormalizeContext } from "@/lib/tools/normalize";

export type EntityInput = {
  userId: string;
  type: string;
  key: string;
  fields: Record<string, unknown>;
  label: string;
  source: string;
};

export async function saveEntity(input: EntityInput): Promise<void> {
  const key = input.key.trim();
  if (!input.userId || !input.type || !key) return;
  await prisma.entity.upsert({
    where: { userId_type_key: { userId: input.userId, type: input.type, key } },
    create: {
      userId: input.userId,
      type: input.type,
      key,
      fields: input.fields as Prisma.InputJsonValue,
      label: input.label.slice(0, 200),
      source: input.source,
    },
    update: {
      fields: input.fields as Prisma.InputJsonValue,
      label: input.label.slice(0, 200),
      source: input.source,
    },
  });
}

export async function listEntities(userId: string, types: string[]) {
  if (!userId || types.length === 0) return [];
  return prisma.entity.findMany({
    where: { userId, type: { in: types } },
    orderBy: { updatedAt: "desc" },
    take: 20,
  });
}

function fieldText(fields: unknown): string {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return "";
  const record = fields as Record<string, unknown>;
  const url = typeof record.url === "string" ? record.url : "";
  const slug = typeof record.slug === "string" ? record.slug : "";
  const id = typeof record.id === "string" ? record.id : typeof record.publicId === "string" ? record.publicId : "";
  return url || slug || id;
}

export async function knownEntitiesBlock(userId: string, types: string[]): Promise<string> {
  const rows = await listEntities(userId, types);
  if (rows.length === 0) return "";
  const lines = rows.map((row) => {
    const detail = fieldText(row.fields);
    return detail ? `- ${row.type} ${row.label}: ${detail}` : `- ${row.type} ${row.label}`;
  });
  return `Known entities:\n${lines.join("\n")}`;
}

export async function organizationContext(userId: string): Promise<NormalizeContext> {
  if (!userId) return {};
  const rows = await listEntities(userId, ["linkedin_org"]);
  const organizations: KnownOrganization[] = [];
  for (const row of rows) {
    if (!row.fields || typeof row.fields !== "object" || Array.isArray(row.fields)) continue;
    const fields = row.fields as Record<string, unknown>;
    const id = typeof fields.id === "string" ? fields.id : row.key;
    const vanityName = typeof fields.slug === "string" ? fields.slug : undefined;
    organizations.push({ id, ...(vanityName ? { vanityName } : {}), name: row.label });
  }
  return { organizations };
}
