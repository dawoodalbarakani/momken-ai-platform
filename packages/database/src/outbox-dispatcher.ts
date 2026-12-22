import { Prisma, PrismaClient } from "@prisma/client";

export interface OutboxEnvelope {
  readonly id: string;
  readonly tenantId: string;
  readonly eventId: string;
  readonly eventType: string;
  readonly runId: string;
  readonly correlationId: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly occurredAt: Date;
  readonly attempts: number;
}

export interface OutboxEventPublisher {
  publish(event: OutboxEnvelope): Promise<void>;
}

export interface OutboxDispatcherOptions {
  readonly workerId: string;
  readonly batchSize?: number;
  readonly leaseMs?: number;
  readonly maxAttempts?: number;
  readonly baseRetryMs?: number;
}

interface ClaimedOutboxRow {
  id: string;
  tenantId: string;
  eventId: string;
  attempts: number;
}

export class PrismaOutboxDispatcher {
  private readonly batchSize: number;
  private readonly leaseMs: number;
  private readonly maxAttempts: number;
  private readonly baseRetryMs: number;

  constructor(
    private readonly client: PrismaClient,
    private readonly publisher: OutboxEventPublisher,
    private readonly options: OutboxDispatcherOptions,
  ) {
    this.batchSize = options.batchSize ?? 20;
    this.leaseMs = options.leaseMs ?? 60_000;
    this.maxAttempts = options.maxAttempts ?? 8;
    this.baseRetryMs = options.baseRetryMs ?? 1_000;
    if (!options.workerId.trim()) throw new Error("INVALID_OUTBOX_WORKER_ID");
    if (!Number.isInteger(this.batchSize) || this.batchSize < 1 || this.batchSize > 100) {
      throw new Error("INVALID_OUTBOX_BATCH_SIZE");
    }
    if (!Number.isInteger(this.leaseMs) || this.leaseMs < 1_000) {
      throw new Error("INVALID_OUTBOX_LEASE");
    }
    if (!Number.isInteger(this.maxAttempts) || this.maxAttempts < 1) {
      throw new Error("INVALID_OUTBOX_MAX_ATTEMPTS");
    }
    if (!Number.isInteger(this.baseRetryMs) || this.baseRetryMs < 1) {
      throw new Error("INVALID_OUTBOX_BASE_RETRY");
    }
  }

  async dispatchBatch(): Promise<{ claimed: number; published: number; failed: number }> {
    const now = new Date();
    const leaseBefore = new Date(now.getTime() - this.leaseMs);
    const rows = await this.client.$transaction((transaction) =>
      transaction.$queryRaw<ClaimedOutboxRow[]>(Prisma.sql`
        WITH candidates AS (
          SELECT o."id"
          FROM "outbox_events" o
          WHERE (
            (o."status" = 'PENDING' AND o."nextAttemptAt" <= ${now})
            OR (o."status" = 'PROCESSING' AND o."lockedAt" < ${leaseBefore})
          )
          ORDER BY o."createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${this.batchSize}
        )
        UPDATE "outbox_events" o
        SET "status" = 'PROCESSING',
            "lockedAt" = ${now},
            "lockedBy" = ${this.options.workerId},
            "attempts" = o."attempts" + 1
        FROM candidates c
        WHERE o."id" = c."id"
        RETURNING o."id", o."tenantId", o."eventId", o."attempts"
      `),
    );

    let published = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        const event = await this.client.agentRunEvent.findFirst({
          where: { tenantId: row.tenantId, id: row.eventId },
        });
        if (!event) throw new Error("OUTBOX_EVENT_PAYLOAD_MISSING");
        await this.publisher.publish({
          id: row.id,
          tenantId: row.tenantId,
          eventId: row.eventId,
          eventType: event.eventType,
          runId: event.runId,
          correlationId: event.correlationId,
          payload: event.payload as Readonly<Record<string, unknown>>,
          occurredAt: event.occurredAt,
          attempts: row.attempts,
        });
        const finalized = await this.client.outboxEvent.updateMany({
          where: { id: row.id, status: "PROCESSING", lockedBy: this.options.workerId },
          data: {
            status: "PUBLISHED",
            publishedAt: new Date(),
            lockedAt: null,
            lockedBy: null,
            lastError: null,
          },
        });
        if (finalized.count === 1) published += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 2_000) : "UNKNOWN_PUBLISH_ERROR";
        const dead = row.attempts >= this.maxAttempts;
        const delay = Math.min(this.baseRetryMs * 2 ** Math.max(0, row.attempts - 1), 15 * 60_000);
        await this.client.outboxEvent.updateMany({
          where: { id: row.id, status: "PROCESSING", lockedBy: this.options.workerId },
          data: {
            status: dead ? "DEAD" : "PENDING",
            nextAttemptAt: new Date(Date.now() + delay),
            lockedAt: null,
            lockedBy: null,
            lastError: message,
          },
        });
        failed += 1;
      }
    }
    return { claimed: rows.length, published, failed };
  }
}
