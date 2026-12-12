-- Incremental subagent findings. A missing submit_report is rebuilt from these rows.
CREATE TABLE "Finding" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "subagentId" TEXT NOT NULL,
    "claim" TEXT NOT NULL,
    "evidence" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Finding_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Finding_runId_subagentId_idx" ON "Finding"("runId", "subagentId");
