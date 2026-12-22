CREATE TYPE "AgentRunStatus" AS ENUM (
  'QUEUED', 'RUNNING', 'WAITING_FOR_APPROVAL', 'SUCCEEDED', 'FAILED', 'CANCELLED'
);
CREATE TYPE "AgentRunMessageRole" AS ENUM ('USER', 'ASSISTANT', 'TOOL');
CREATE TYPE "AgentApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');

CREATE UNIQUE INDEX "agent_versions_tenantId_id_key" ON "agent_versions"("tenantId", "id");

CREATE TABLE "agent_runs" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "agentId" TEXT NOT NULL,
  "agentVersionId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "status" "AgentRunStatus" NOT NULL DEFAULT 'QUEUED',
  "input" TEXT NOT NULL,
  "output" TEXT,
  "errorCode" TEXT,
  "errorMessage" TEXT,
  "correlationId" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "agent_runs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agent_run_messages" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "runId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "role" "AgentRunMessageRole" NOT NULL,
  "content" TEXT NOT NULL,
  "toolCallId" TEXT,
  "toolName" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_run_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agent_approvals" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "runId" TEXT NOT NULL,
  "toolCallId" TEXT NOT NULL,
  "toolId" TEXT NOT NULL,
  "arguments" JSONB NOT NULL,
  "status" "AgentApprovalStatus" NOT NULL DEFAULT 'PENDING',
  "reason" TEXT NOT NULL,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedAt" TIMESTAMP(3),
  "decidedByUserId" TEXT,
  CONSTRAINT "agent_approvals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agent_run_events" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "runId" TEXT NOT NULL,
  "correlationId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_run_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "agent_runs_tenantId_status_createdAt_idx"
  ON "agent_runs"("tenantId", "status", "createdAt");
CREATE INDEX "agent_runs_tenantId_agentId_createdAt_idx"
  ON "agent_runs"("tenantId", "agentId", "createdAt");
CREATE INDEX "agent_runs_tenantId_correlationId_idx"
  ON "agent_runs"("tenantId", "correlationId");
CREATE UNIQUE INDEX "agent_runs_tenantId_id_key" ON "agent_runs"("tenantId", "id");
CREATE UNIQUE INDEX "agent_run_messages_tenantId_runId_sequence_key"
  ON "agent_run_messages"("tenantId", "runId", "sequence");
CREATE INDEX "agent_run_messages_tenantId_runId_createdAt_idx"
  ON "agent_run_messages"("tenantId", "runId", "createdAt");
CREATE UNIQUE INDEX "agent_approvals_tenantId_runId_toolCallId_key"
  ON "agent_approvals"("tenantId", "runId", "toolCallId");
CREATE INDEX "agent_approvals_tenantId_status_requestedAt_idx"
  ON "agent_approvals"("tenantId", "status", "requestedAt");
CREATE INDEX "agent_run_events_tenantId_runId_occurredAt_idx"
  ON "agent_run_events"("tenantId", "runId", "occurredAt");

ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_tenantId_agentVersionId_fkey"
  FOREIGN KEY ("tenantId", "agentVersionId") REFERENCES "agent_versions"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_run_messages" ADD CONSTRAINT "agent_run_messages_tenantId_runId_fkey"
  FOREIGN KEY ("tenantId", "runId") REFERENCES "agent_runs"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_approvals" ADD CONSTRAINT "agent_approvals_tenantId_runId_fkey"
  FOREIGN KEY ("tenantId", "runId") REFERENCES "agent_runs"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_run_events" ADD CONSTRAINT "agent_run_events_tenantId_runId_fkey"
  FOREIGN KEY ("tenantId", "runId") REFERENCES "agent_runs"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
