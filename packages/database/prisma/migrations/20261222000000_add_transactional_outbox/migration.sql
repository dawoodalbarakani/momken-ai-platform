CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD');

CREATE UNIQUE INDEX "agent_run_events_tenantId_id_key"
  ON "agent_run_events"("tenantId", "id");

CREATE TABLE "outbox_events" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "lockedBy" TEXT,
  "publishedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "outbox_events_tenantId_id_key" ON "outbox_events"("tenantId", "id");
CREATE UNIQUE INDEX "outbox_events_tenantId_eventId_key" ON "outbox_events"("tenantId", "eventId");
CREATE INDEX "outbox_events_status_nextAttemptAt_createdAt_idx"
  ON "outbox_events"("status", "nextAttemptAt", "createdAt");
CREATE INDEX "outbox_events_lockedAt_idx" ON "outbox_events"("lockedAt");

ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_tenantId_eventId_fkey"
  FOREIGN KEY ("tenantId", "eventId") REFERENCES "agent_run_events"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
