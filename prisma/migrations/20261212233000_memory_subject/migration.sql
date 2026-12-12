-- Optional entity key on agent memory. Existing rows stay subject = null.
ALTER TABLE "AgentMemory" ADD COLUMN "subject" TEXT;

-- One row per agent, user, and kind before subject existed.
WITH ranked AS (
  SELECT "id",
    row_number() OVER (
      PARTITION BY "agentId", "userId", "kind"
      ORDER BY "updatedAt" DESC, "id" DESC
    ) AS rn
  FROM "AgentMemory"
)
DELETE FROM "AgentMemory"
WHERE "id" IN (SELECT "id" FROM ranked WHERE rn > 1);

DROP INDEX "AgentMemory_agentId_userId_kind_idx";

-- Null subjects count as the same key, so the unscoped memory stays unique.
CREATE UNIQUE INDEX "AgentMemory_agentId_userId_kind_subject_key"
ON "AgentMemory"("agentId", "userId", "kind", "subject")
NULLS NOT DISTINCT;
