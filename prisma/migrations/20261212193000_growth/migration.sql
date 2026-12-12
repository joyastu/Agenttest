-- AlterTable
ALTER TABLE "Run" ADD COLUMN "dataCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "Run" ADD COLUMN "imageCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ApiCache" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "api" TEXT NOT NULL,
    "response" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiCache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrandProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "profileUrl" TEXT NOT NULL,
    "companyUrl" TEXT NOT NULL DEFAULT '',
    "niche" TEXT NOT NULL DEFAULT '',
    "audience" TEXT NOT NULL DEFAULT '',
    "tone" TEXT NOT NULL DEFAULT '',
    "topPosts" JSONB NOT NULL,
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "metricsSyncedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrandProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Playbook" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "examples" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Playbook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Post" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "hookType" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "hypothesis" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL DEFAULT '',
    "linkedinUrn" TEXT NOT NULL DEFAULT '',
    "reactions" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "reposts" INTEGER NOT NULL DEFAULT 0,
    "syncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Post_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Insight" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Insight_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApiCache_key_key" ON "ApiCache"("key");
CREATE INDEX "ApiCache_expiresAt_idx" ON "ApiCache"("expiresAt");
CREATE UNIQUE INDEX "BrandProfile_userId_agentId_key" ON "BrandProfile"("userId", "agentId");
CREATE INDEX "BrandProfile_userId_idx" ON "BrandProfile"("userId");
CREATE UNIQUE INDEX "Playbook_userId_agentId_key" ON "Playbook"("userId", "agentId");
CREATE INDEX "Playbook_userId_idx" ON "Playbook"("userId");
CREATE INDEX "Post_userId_agentId_idx" ON "Post"("userId", "agentId");
CREATE UNIQUE INDEX "Insight_userId_agentId_key" ON "Insight"("userId", "agentId");
CREATE INDEX "Insight_userId_idx" ON "Insight"("userId");
