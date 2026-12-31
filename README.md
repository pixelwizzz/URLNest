# URLNest

**A self-hosted URL management platform with asynchronous analytics.**

> Release `v1.1.0` · Licensed under the [MIT License](./LICENSE)

## Interface & Architecture

| Operations Ledger (`/` — Light Theme)                        | Interactive GSAP Architecture Docs (`/docs` — Dark Theme)          |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| ![URLNest Live Dashboard](./docs/assets/dashboard-light.png) | ![URLNest GSAP Diagram Docs](./docs/assets/docs-diagrams-dark.png) |

## Overview

URLNest is built around a focused engineering premise: short-link redirection should stay fast and resilient even when analytics or auxiliary services experience load or downtime, while giving individuals and small teams complete ownership over their links and telemetry.

Rather than coupling database writes to every redirect or splitting into heavyweight microservices, URLNest uses a **modular TypeScript monolith** (`shared`, `backend`, `frontend`) backed by **PostgreSQL 17** and **Redis 8**.

## Core Capabilities

- **Short Link Management & Redirection**
  - Deterministic **Base62** short codes derived from a PostgreSQL `bigint` sequence (starting at `100000`), alongside optional custom aliases (`3–32` characters).
  - Per-link expiration timestamps, active/inactive toggling, soft deletion without code reuse, and HTTP `302` redirects so destination updates propagate immediately without stale browser caches.
- **Asynchronous Click Analytics**
  - Redirect responses enqueue click metadata into a Redis Stream (`urlnest:clicks`) off the critical path.
  - A dedicated background worker consumes stream events in batches, deduplicates deliveries, and updates raw click records (`click_events`) and UTC daily aggregates (`daily_clicks`, `daily_visitors`) in PostgreSQL.
  - Tracks total clicks, time-series trends, estimated unique visitors, device categories, browsers, referrer hosts, top URLs, and optional country breakdowns via a local GeoIP `.mmdb` database.
- **Dual-Experience Web Portal**
  - **Operations Dashboard (`/`, `/app/*`)**: React 19 + TanStack Query interface supporting an interactive unauthenticated **Preview Mode** and live administrator management once signed in.
  - **Built-in Documentation Portal (`/docs`)**: Six-section reference with client-side search and interactive **GSAP** architecture schematics explaining redirect caching, stream processing, and failure recovery.
- **Single-Administrator Access Control**
  - Private management paired with public redirects: first-time setup is guarded by a one-time `SETUP_TOKEN`, passwords are hashed with **Argon2**, and sessions are persisted in PostgreSQL via `HttpOnly` cookies with rate-limited endpoints.

## System Architecture

```text
Client ──▶ Fastify API (server.js)
             ├── Redirect path: Redis cache-aside (50ms timeout) ──miss──▶ PostgreSQL
             │                    └── async publish ──▶ Redis Stream (urlnest:clicks)
             └── Management API (/api/v1/*) ──▶ PostgreSQL
                                                  ▲
           Analytics Worker (worker.js) ──────────┘ (batch consume, rollup, DLQ)
```

- **Workspace Packages**:
  - `@urlnest/shared`: Zod validation contracts, API error types, and Base62 encoding/decoding utilities.
  - `@urlnest/backend`: Fastify v5 HTTP server, Drizzle ORM schema/migrations, Redis cache-aside client, stream publisher/consumer, and a Node process supervisor running under `tini` that isolates the API (`server.js`) and analytics worker (`worker.js`).
  - `@urlnest/frontend`: React 19 single-page application bundled with Vite, featuring Mineral Pine Light and True Graphite Dark themes.

## Reliability & Privacy Design

- **Graceful Degradation**:
  - If Redis is unavailable, redirects transparently fall back to PostgreSQL (`302`) and `/health/ready` reports `200` (`degraded`).
  - If PostgreSQL is temporarily unreachable, cached links continue serving `302` redirects while `/health/ready` signals `503`.
  - Malformed stream payloads are isolated to a dead-letter stream (`urlnest:clicks:dlq`), while transient database outages pause worker consumption with exponential backoff without dropping valid events.
- **Privacy by Default**:
  - Visitor IP addresses are **never stored** in PostgreSQL, Redis, or logs; optional GeoIP country resolution happens strictly in memory before the IP is discarded.
  - Unique visitor estimation uses an optional first-party cookie (`un_vid`) stored only as a keyed **HMAC-SHA256** hash (`VISITOR_HASH_SECRET`), governed by configurable retention (90 days by default) and explicitly labeled as an estimate in analytics responses.

## Measured Performance

Under a `200 req/s` constant-arrival-rate `k6` benchmark against the warm Redis cache path (`3,001` requests over `15s`), URLNest achieved **`0.00%` failed requests**, **`1.16 ms` median** latency, and **`2.20 ms` p95** latency (full conditions in the [Benchmark Report](./docs/benchmark-report.md)).

## Engineering Documentation

- [Architecture Decision Records (ADRs)](./docs/decisions/README.md) — rationale and trade-offs across stack, Base62 IDs, HTTP 302 redirects, Redis Streams, sessions, and visitor privacy.
- [Benchmark Report](./docs/benchmark-report.md) — measured load-test methodology and latency percentiles.
- [Failure Recovery Runbook](./docs/failure-recovery.md) — verified chaos drills (Redis down, PostgreSQL down, worker kill, backup/restore) and diagnostic procedures.
- [OpenAPI Specification](./docs/openapi.json) — generated HTTP API schema.
