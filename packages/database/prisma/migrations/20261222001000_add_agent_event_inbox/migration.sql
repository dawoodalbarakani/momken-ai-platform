CREATE TABLE "agent_event_inbox" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "consumerName" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "streamMessageId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "correlationId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "agent_event_inbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "agent_event_inbox_tenantId_consumerName_eventId_key"
ON "agent_event_inbox"("tenantId", "consumerName", "eventId");

CREATE INDEX "agent_event_inbox_tenantId_receivedAt_idx"
ON "agent_event_inbox"("tenantId", "receivedAt");

ALTER TABLE "agent_event_inbox"
ADD CONSTRAINT "agent_event_inbox_tenantId_eventId_fkey"
FOREIGN KEY ("tenantId", "eventId") REFERENCES "agent_run_events"("tenantId", "id")
ON DELETE CASCADE ON UPDATE CASCADE;
