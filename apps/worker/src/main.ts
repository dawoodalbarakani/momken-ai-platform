import { randomUUID } from "node:crypto";
import { createClient } from "redis";
import { prisma, PrismaOutboxDispatcher, type OutboxEnvelope, type OutboxEventPublisher } from "@momken/database";
import { RedisInboxConsumer } from "./redis-inbox-consumer.js";

const redisUrl = process.env.REDIS_URL;
if (!redisUrl) throw new Error("REDIS_URL_REQUIRED");

const pollIntervalMs = Number(process.env.OUTBOX_POLL_INTERVAL_MS ?? 1_000);
const batchSize = Number(process.env.OUTBOX_BATCH_SIZE ?? 20);
const leaseMs = Number(process.env.OUTBOX_LEASE_MS ?? 60_000);
const maxAttempts = Number(process.env.OUTBOX_MAX_ATTEMPTS ?? 8);
const streamName = process.env.OUTBOX_REDIS_STREAM ?? "momken:agent-events";
const consumerGroup = process.env.EVENT_CONSUMER_GROUP ?? "momken-agent-events-v1";
const consumerBatchSize = Number(process.env.EVENT_CONSUMER_BATCH_SIZE ?? 20);
const consumerBlockMs = Number(process.env.EVENT_CONSUMER_BLOCK_MS ?? 1_000);
const reclaimIdleMs = Number(process.env.EVENT_RECLAIM_IDLE_MS ?? 60_000);
const deadLetterStream = process.env.EVENT_DEAD_LETTER_STREAM ?? `${streamName}:dead`;

for (const [name, value, min, max] of [
  ["OUTBOX_POLL_INTERVAL_MS", pollIntervalMs, 100, 60_000],
  ["OUTBOX_BATCH_SIZE", batchSize, 1, 100],
  ["OUTBOX_LEASE_MS", leaseMs, 1_000, 900_000],
  ["OUTBOX_MAX_ATTEMPTS", maxAttempts, 1, 100],
  ["EVENT_CONSUMER_BATCH_SIZE", consumerBatchSize, 1, 100],
  ["EVENT_CONSUMER_BLOCK_MS", consumerBlockMs, 100, 10_000],
  ["EVENT_RECLAIM_IDLE_MS", reclaimIdleMs, 1_000, 900_000],
] as const) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`INVALID_${name}`);
}
if (!consumerGroup.trim() || !streamName.trim() || !deadLetterStream.trim()) {
  throw new Error("INVALID_REDIS_STREAM_CONFIGURATION");
}

const workerId = process.env.WORKER_ID?.trim() || `worker-${randomUUID()}`;
const publisherRedis = createClient({ url: redisUrl });
const consumerRedis = createClient({ url: redisUrl });
for (const client of [publisherRedis, consumerRedis]) {
  client.on("error", (error) => {
    process.stderr.write(`{"level":"error","service":"worker","message":"redis_client_error","error":${JSON.stringify(error.message)}}\n`);
  });
}

class RedisStreamPublisher implements OutboxEventPublisher {
  constructor(private readonly stream: string) {}
  async publish(event: OutboxEnvelope): Promise<void> {
    await publisherRedis.xAdd(this.stream, "*", {
      event: JSON.stringify(event),
      tenantId: event.tenantId,
      eventId: event.eventId,
      eventType: event.eventType,
    });
  }
}

let stopping = false;
let wakePoll: (() => void) | undefined;
let shutdownPromise: Promise<void> | undefined;

function requestStop(signal: string): void {
  if (stopping) return;
  stopping = true;
  process.stdout.write(`{"level":"info","service":"worker","message":"shutdown_signal","signal":${JSON.stringify(signal)}}\n`);
  wakePoll?.();
}

function waitForNextPoll(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { wakePoll = undefined; resolve(); }, pollIntervalMs);
    wakePoll = () => { clearTimeout(timer); wakePoll = undefined; resolve(); };
  });
}

async function shutdown(): Promise<void> {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    await Promise.all([
      publisherRedis.isOpen ? publisherRedis.quit() : Promise.resolve(),
      consumerRedis.isOpen ? consumerRedis.quit() : Promise.resolve(),
    ]);
    await prisma.$disconnect();
  })();
  return shutdownPromise;
}

process.once("SIGINT", () => requestStop("SIGINT"));
process.once("SIGTERM", () => requestStop("SIGTERM"));

async function publishLoop(dispatcher: PrismaOutboxDispatcher): Promise<void> {
  while (!stopping) {
    try {
      const result = await dispatcher.dispatchBatch();
      if (result.claimed > 0) {
        process.stdout.write(`{"level":"info","service":"worker","message":"outbox_batch","claimed":${result.claimed},"published":${result.published},"failed":${result.failed}}\n`);
      }
    } catch (error) {
      process.stderr.write(`{"level":"error","service":"worker","message":"outbox_dispatch_failed","error":${JSON.stringify(error instanceof Error ? error.message : String(error))}}\n`);
    }
    if (!stopping) await waitForNextPoll();
  }
}

async function consumeLoop(consumer: RedisInboxConsumer): Promise<void> {
  while (!stopping) {
    try {
      const result = await consumer.consumeBatch();
      if (result.received > 0) {
        process.stdout.write(`{"level":"info","service":"worker","message":"inbox_batch","received":${result.received},"acknowledged":${result.acknowledged},"deadLettered":${result.deadLettered}}\n`);
      }
    } catch (error) {
      process.stderr.write(`{"level":"error","service":"worker","message":"inbox_consume_batch_failed","error":${JSON.stringify(error instanceof Error ? error.message : String(error))}}\n`);
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  }
}

async function main(): Promise<void> {
  await prisma.$connect();
  await Promise.all([publisherRedis.connect(), consumerRedis.connect()]);

  const dispatcher = new PrismaOutboxDispatcher(
    prisma,
    new RedisStreamPublisher(streamName),
    { workerId, batchSize, leaseMs, maxAttempts },
  );
  const consumer = new RedisInboxConsumer(consumerRedis, prisma, {
    stream: streamName,
    group: consumerGroup,
    consumer: workerId,
    batchSize: consumerBatchSize,
    blockMs: consumerBlockMs,
    reclaimIdleMs,
    deadLetterStream,
  });
  await consumer.initialize();

  process.stdout.write(`{"level":"info","service":"worker","message":"started","workerId":${JSON.stringify(workerId)},"stream":${JSON.stringify(streamName)},"consumerGroup":${JSON.stringify(consumerGroup)}}\n`);
  await Promise.all([publishLoop(dispatcher), consumeLoop(consumer)]);
}

try {
  await main();
} catch (error) {
  process.stderr.write(`{"level":"fatal","service":"worker","message":"startup_failed","error":${JSON.stringify(error instanceof Error ? error.message : String(error))}}\n`);
  process.exitCode = 1;
} finally {
  await shutdown();
}
