CREATE TYPE "AgentStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

CREATE TABLE "agents" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "status" "AgentStatus" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "agents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agent_versions" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "agentId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "systemPrompt" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "allowedToolIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_versions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "agents_tenantId_id_key" ON "agents"("tenantId", "id");
CREATE INDEX "agents_tenantId_updatedAt_idx" ON "agents"("tenantId", "updatedAt");
CREATE UNIQUE INDEX "agent_versions_tenantId_agentId_version_key"
  ON "agent_versions"("tenantId", "agentId", "version");
CREATE INDEX "agent_versions_tenantId_agentId_createdAt_idx"
  ON "agent_versions"("tenantId", "agentId", "createdAt");

ALTER TABLE "agents" ADD CONSTRAINT "agents_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_versions" ADD CONSTRAINT "agent_versions_tenantId_agentId_fkey"
  FOREIGN KEY ("tenantId", "agentId") REFERENCES "agents"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
