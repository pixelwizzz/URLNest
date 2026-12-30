# ADR-004: Redis Streams for Click Events

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

Recording a click synchronously in PostgreSQL during `GET /:code` couples redirect latency and availability to analytics writes. URLNest needs asynchronous click processing with consumer groups, retries, dead-letter handling, and bounded memory without adding heavy broker infrastructure.

## Alternatives

1. **Synchronous PostgreSQL writes on redirect:** simpler, but adds write latency to every redirect and fails or blocks redirects during database slowdowns.
2. **Apache Kafka or RabbitMQ:** strong durability and throughput, but violates the minimal-infrastructure principle (three containers total) and increases RAM/operational burden for self-hosters.
3. **In-process queue only:** loses all queued clicks if the process restarts or crashes.
4. **Redis Streams (`XADD` / `XREADGROUP` / `XAUTOCLAIM`):** reuses the existing Redis container, supports consumer groups, pending message recovery, bounded `MAXLEN ~ 100000`, and a dead-letter stream (`urlnest:clicks:dlq`).

## Decision

Use Redis Streams (`urlnest:clicks` with consumer group `analytics` and dead-letter stream `urlnest:clicks:dlq`) as the asynchronous transport between the API and worker processes. The worker validates events with the shared Zod schema, reclaims idle messages after 60 s via `XAUTOCLAIM` (up to 5 deliveries), writes idempotently via `event_id` uniqueness in PostgreSQL, and `XACK`s only after commit.

## Consequences

- Redirects stay fast and continue functioning even when the worker is stopped.
- Delivery is at-least-once after Redis accepts the event, backed by idempotent SQL writes (`ON CONFLICT (event_id) DO NOTHING`).
- Events are explicitly best-effort during a Redis outage or extreme backlog beyond `MAXLEN`, which is documented honestly.
