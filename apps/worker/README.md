# Momken Worker

The worker polls the PostgreSQL transactional outbox and publishes event envelopes to a Redis Stream.

## Required environment

- `DATABASE_URL`: PostgreSQL connection string.
- `REDIS_URL`: Redis connection string.

Optional settings:

- `WORKER_ID`: stable operator-provided worker identifier; otherwise generated per process.
- `OUTBOX_REDIS_STREAM`: stream name (default `momken:agent-events`).
- `OUTBOX_POLL_INTERVAL_MS`: polling interval (default 1000; allowed 100–60000).
- `OUTBOX_BATCH_SIZE`: claimed events per batch (default 20; allowed 1–100).
- `OUTBOX_LEASE_MS`: processing lease (default 60000; allowed 1000–900000).
- `OUTBOX_MAX_ATTEMPTS`: attempts before DEAD (default 8; allowed 1–100).

Run locally with `pnpm --filter @momken/worker dev`; build and run with `pnpm --filter @momken/worker build` and `pnpm --filter @momken/worker start`.

## Delivery contract

Publishing is **at least once**, not exactly once. If Redis accepts an entry but the worker loses its lease or exits before marking the outbox row PUBLISHED, the event can be published again. Consumers must deduplicate by the stable `eventId` (and tenant scope) before applying side effects. Redis Streams are the transport boundary; consumer groups and consumer retry/dead-letter policy are separate responsibilities.

The process uses one sequential poll loop (no overlapping batches). SIGINT/SIGTERM stop future polling and allow the current batch to finish before Redis and Prisma connections close. A failed Redis connection is treated as a startup failure; dispatch errors are logged and retried on the next poll.
