# Momken Worker

The worker runs two sequential loops over independent Redis connections:

1. PostgreSQL transactional outbox → Redis Stream publisher.
2. Redis Stream consumer group → durable PostgreSQL agent-event inbox.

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
- `EVENT_CONSUMER_GROUP`: consumer group (default `momken-agent-events-v1`).
- `EVENT_CONSUMER_BATCH_SIZE`: read/reclaim batch size (default 20; allowed 1–100).
- `EVENT_CONSUMER_BLOCK_MS`: blocking read duration (default 1000; allowed 100–10000).
- `EVENT_RECLAIM_IDLE_MS`: pending-message idle time before reclaim (default 60000; minimum 1000).
- `EVENT_DEAD_LETTER_STREAM`: malformed-event stream (default `momken:agent-events:dead`).

## Consumer behavior

The consumer group is created from stream offset `0` with `MKSTREAM`, so existing entries are not skipped. It reclaims idle pending entries with `XAUTOCLAIM`, reads new entries with `XREADGROUP`, validates envelopes, and writes valid events to `agent_event_inbox`. A unique key on tenant, consumer group, and event ID makes repeated deliveries safe for this durable inbox. Redis entries are acknowledged only after the inbox write succeeds (or after a malformed entry is durably copied to the dead-letter stream).

This stage is a durable event-ingestion boundary, **not yet a business-side-effect executor**. Future domain handlers must run their database side effects in the same transaction as their own idempotency receipt, or pass the stable event ID as an idempotency key to external services.

Publishing and consuming remain at-least-once. Redis pending entries are retried after the reclaim idle threshold. Malformed envelopes are copied to the dead-letter stream. Transient database/Redis errors leave messages pending for retry.

## Shutdown

The process uses sequential loops with independent publisher and blocking-consumer connections. SIGINT/SIGTERM stop new polling; an in-flight batch is allowed to finish before Redis and Prisma connections close.
