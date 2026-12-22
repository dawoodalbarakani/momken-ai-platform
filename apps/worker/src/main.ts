import { randomUUID } from "node:crypto";
import { createClient } from "redis";
import { prisma, PrismaOutboxDispatcher, type OutboxEnvelope, type OutboxEventPublisher } from "@momken/database";

const redisUrl = process.env.REDIS_URL;
if (!redisUrl) throw new Error("REDIS_URL_REQUIRED");

const pollIntervalMs = Number(process.env.OUTBOX_POLL_INTERVAL_MS ?? 1_000);
const batchSize = Number(process.env.OUTBOX_BATCH_SIZE ?? 20);
const leaseMs = Number(process.env.OUTBOX_LEASE_MS ?? 60_000);
const maxAttempts = Number(process.env.OUTBOX_MAX_ATTEMPTS ?? 8);
const streamName = process.env.OUTBOX_REDIS_STREAM ?? "momken:agent-events";

for (const [name, value, min, max] of [
  ["OUTBOX_POLL_INTERVAL_MS", pollIntervalMs, 100, 60_000],
  ["OUTBOX_BATCH_SIZE", batchSize, 1, 100],
  ["OUTBOX_LEASE_MS", leaseMs, 1_000, 900_000],
  ["OUTBOX_MAX_ATTEMPTS", maxAttempts, 1, 100],
] as const) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`INVALID_${name}`);
  }
}

const workerId = process.env.WORKER_ID?.trim() || `worker-${randomUUID()}`;
const redis = createClient({ url: redisUrl });
redis.on("error", (error) => {
  process.stderr.write(`{"level":"error","service":"worker","message":"redis_client_error","error":${JSON.stringify(error.message)}}\n`);
});

class RedisStreamPublisher implements OutboxEventPublisher {
  constructor(private readonly client: typeof redis, private readonly stream: string) {}

  async publish(event: OutboxEnvelope): Promise<void> {
    await this.client.xAdd(this.stream, "*", {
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
    const timer = setTimeout(() => {
      wakePoll = undefined;
      resolve();
    }, pollIntervalMs);
    wakePoll = () => {
      clearTimeout(timer);
      wakePoll = undefined;
      resolve();
    };
  });
}

async function shutdown(): Promise<void> {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    if (redis.isOpen) await redis.quit();
    await prisma.$disconnect();
  })();
  return shutdownPromise;
}

process.once("SIGINT", () => requestStop("SIGINT"));
process.once("SIGTERM", () => requestStop("SIGTERM"));

async function main(): Promise<void> {
  await prisma.$connect();
  await redis.connect();

  const dispatcher = new PrismaOutboxDispatcher(
    prisma,
    new RedisStreamPublisher(redis, streamName),
    { workerId, batchSize, leaseMs, maxAttempts },
  );

  process.stdout.write(`{"level":"info","service":"worker","message":"started","workerId":${JSON.stringify(workerId)},"stream":${JSON.stringify(streamName)},"pollIntervalMs":${pollIntervalMs}}\n`);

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

try {
  await main();
} catch (error) {
  process.stderr.write(`{"level":"fatal","service":"worker","message":"startup_failed","error":${JSON.stringify(error instanceof Error ? error.message : String(error))}}\n`);
  process.exitCode = 1;
} finally {
  await shutdown();
}
