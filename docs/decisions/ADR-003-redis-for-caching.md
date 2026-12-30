# ADR-003: Redis for Caching

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

The public redirect path (`GET /:code`) is the hottest endpoint in URLNest. Querying PostgreSQL on every redirect adds avoidable database load and latency, yet short URLs can be edited, deactivated, expired, or deleted at any time by the administrator.

## Alternatives

1. **No cache (PostgreSQL only):** simplest consistency model, but every redirect hits disk/connection pool and degrades if PostgreSQL slows down.
2. **In-process memory cache only:** fast, but cannot be shared or coordinated across restarts, and still leaves the container without negative/invalidation state persistence if restarted independently.
3. **Redis cache-aside with `SET NX` and invalidation markers:** sub-millisecond reads, shared state, bounded memory via `volatile-lru`, and explicit race protection on edits.

## Decision

Use Redis 8 as a cache-aside layer under `urlnest:url:{code}` with:

- Active link entries cached for 1 hour (or until `expiresAt` if shorter), verifying `expiresAt` on every hit.
- Negative cache entries (`{state: "missing"}`) cached for 60 seconds.
- Short-lived invalidation markers (`{state: "invalidated"}`, 5 s TTL) written on edits/deletes, paired with `SET NX` on cache fills to prevent stale concurrent fills.
- Strict 50 ms timeout on redirect-path Redis calls and automatic fallback to PostgreSQL when Redis is unavailable.

## Consequences

- Warm redirects succeed even if PostgreSQL is temporarily unreachable.
- Redirects continue via PostgreSQL if Redis is down.
- Because Redis is shared with Streams (`ADR-004`), Redis must be configured with `maxmemory-policy volatile-lru` so only TTL-bearing cache keys are evicted, never stream entries.
