-- Full tool results, kept for 30 days and read back by result_query, result_get, and result_search.
CREATE TABLE "ToolResult" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "raw" JSONB NOT NULL,
    "itemCount" INTEGER NOT NULL,
    "fields" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ToolResult_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ToolResult_runId_idx" ON "ToolResult"("runId");
CREATE INDEX "ToolResult_userId_createdAt_idx" ON "ToolResult"("userId", "createdAt");
