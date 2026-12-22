import { Prisma, PrismaClient } from "@momken/database";
import { createClient } from "redis";
type RedisClient = ReturnType<typeof createClient>;

interface RedisStreamMessage {
  readonly id: string;
  readonly message: Record<string, string>;
}

interface RedisStreamBatch {
  readonly name: string;
  readonly messages: RedisStreamMessage[];
}

interface AgentEventEnvelope {
  readonly tenantId: string;
  readonly eventId: string;
  readonly eventType: string;
  readonly runId: string;
  readonly correlationId: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly occurredAt: string;
}

function parseEnvelope(raw: string | undefined): AgentEventEnvelope {
  if (!raw) throw new Error("EVENT_ENVELOPE_MISSING");
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("EVENT_ENVELOPE_INVALID_JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("EVENT_ENVELOPE_INVALID");
  }
  const event = value as Record<string, unknown>;
  for (const field of ["tenantId", "eventId", "eventType", "runId", "correlationId", "occurredAt"]) {
    if (typeof event[field] !== "string" || event[field].length === 0) {
      throw new Error(`EVENT_ENVELOPE_INVALID_${field.toUpperCase()}`);
    }
  }
  if (!event.payload || typeof event.payload !== "object" || Array.isArray(event.payload)) {
    throw new Error("EVENT_ENVELOPE_INVALID_PAYLOAD");
  }
  if (Number.isNaN(Date.parse(event.occurredAt as string))) {
    throw new Error("EVENT_ENVELOPE_INVALID_OCCURRED_AT");
  }
  return {
    tenantId: event.tenantId as string,
    eventId: event.eventId as string,
    eventType: event.eventType as string,
    runId: event.runId as string,
    correlationId: event.correlationId as string,
    payload: event.payload as Record<string, unknown>,
    occurredAt: event.occurredAt as string,
  };
}

export interface RedisInboxConsumerOptions {
  readonly stream: string;
  readonly group: string;
  readonly consumer: string;
  readonly batchSize: number;
  readonly blockMs: number;
  readonly reclaimIdleMs: number;
  readonly deadLetterStream: string;
}

export class RedisInboxConsumer {
  private reclaimCursor = "0-0";

  constructor(
    private readonly redis: RedisClient,
    private readonly database: PrismaClient,
    private readonly options: RedisInboxConsumerOptions,
  ) {}

  async initialize(): Promise<void> {
    try {
      await this.redis.xGroupCreate(this.options.stream, this.options.group, "0", { MKSTREAM: true });
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes("BUSYGROUP")) throw error;
    }
  }

  async consumeBatch(): Promise<{ received: number; acknowledged: number; deadLettered: number }> {
    const reclaimed = await this.redis.xAutoClaim(
      this.options.stream,
      this.options.group,
      this.options.consumer,
      this.options.reclaimIdleMs,
      this.reclaimCursor,
      { COUNT: this.options.batchSize },
    );
    this.reclaimCursor = reclaimed.nextId || "0-0";

    const pending = reclaimed.messages as RedisStreamMessage[];
    const fresh = await this.redis.xReadGroup(
      this.options.group,
      this.options.consumer,
      [{ key: this.options.stream, id: ">" }],
      { COUNT: this.options.batchSize, BLOCK: this.options.blockMs },
    ) as RedisStreamBatch[] | null;

    const messages = [
      ...pending,
      ...(fresh ?? []).flatMap((batch) => batch.messages),
    ];
    let acknowledged = 0;
    let deadLettered = 0;

    for (const message of messages) {
      try {
        const event = parseEnvelope(message.message.event);
        await this.database.agentEventInbox.createMany({
          data: [{
            tenantId: event.tenantId,
            consumerName: this.options.group,
            eventId: event.eventId,
            streamMessageId: message.id,
            eventType: event.eventType,
            runId: event.runId,
            correlationId: event.correlationId,
            payload: event.payload as Prisma.InputJsonValue,
            occurredAt: new Date(event.occurredAt),
          }],
          skipDuplicates: true,
        });
        const acked = await this.redis.xAck(this.options.stream, this.options.group, message.id);
        acknowledged += acked;
      } catch (error) {
        const reason = error instanceof Error ? error.message.slice(0, 500) : "UNKNOWN_CONSUMER_ERROR";
        if (reason.startsWith("EVENT_ENVELOPE_")) {
          await this.redis.xAdd(this.options.deadLetterStream, "*", {
            sourceStream: this.options.stream,
            sourceMessageId: message.id,
            consumerGroup: this.options.group,
            reason,
            rawEvent: message.message.event ?? "",
          });
          const acked = await this.redis.xAck(this.options.stream, this.options.group, message.id);
          acknowledged += acked;
          deadLettered += 1;
        } else {
          process.stderr.write(`{"level":"error","service":"worker","message":"inbox_consume_failed","messageId":${JSON.stringify(message.id)},"error":${JSON.stringify(reason)}}\n`);
        }
      }
    }

    return { received: messages.length, acknowledged, deadLettered };
  }
}
