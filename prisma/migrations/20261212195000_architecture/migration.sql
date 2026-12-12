-- Agent config replaces the old prompt, tool list, and researcher flag.
ALTER TABLE "Agent" ADD COLUMN "instructions" TEXT;
ALTER TABLE "Agent" ADD COLUMN "allowedTools" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Agent" ADD COLUMN "subagents" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Agent" ADD COLUMN "memoryKinds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Agent" ADD COLUMN "outputTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "Agent"
SET "instructions" = "systemPrompt",
    "allowedTools" = "tools";

ALTER TABLE "Agent" ALTER COLUMN "instructions" SET NOT NULL;
ALTER TABLE "Agent" DROP COLUMN "systemPrompt";
ALTER TABLE "Agent" DROP COLUMN "tools";
ALTER TABLE "Agent" DROP COLUMN "useResearcher";

DROP TABLE "BrandProfile";
DROP TABLE "Playbook";
DROP TABLE "Post";
DROP TABLE "Insight";

CREATE TABLE "AgentMemory" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentMemory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Output" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "externalId" TEXT NOT NULL DEFAULT '',
    "metrics" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'saved',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Output_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AgentMemory_agentId_userId_kind_idx" ON "AgentMemory"("agentId", "userId", "kind");
CREATE INDEX "Output_agentId_userId_type_idx" ON "Output"("agentId", "userId", "type");

ALTER TABLE "AgentMemory" ADD CONSTRAINT "AgentMemory_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Output" ADD CONSTRAINT "Output_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
