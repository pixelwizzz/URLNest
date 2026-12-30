# ADR-006: HTTP 302 Redirects

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

When a visitor requests `GET /:code`, the server must choose between a permanent redirect (`301` or `308`) and a temporary redirect (`302` or `307`). URLNest supports editing destination URLs, deactivating links, expiring links, and counting every visit in analytics.

## Alternatives

1. **HTTP 301 / 308 (Permanent Redirect):** browsers and intermediate caches store the redirect indefinitely, bypassing URLNest on repeat visits. Analytics would severely undercount, and link edits, expirations, or deactivations would not take effect for returning visitors.
2. **HTTP 302 with `Cache-Control: private, no-store`:** instructs browsers and proxies not to cache the redirect response, ensuring every visit passes through URLNest.

## Decision

Return HTTP `302 Found` with `Cache-Control: private, no-store` on active short link redirects (`GET /:code` and `HEAD /:code`). Return `404` for unknown/malformed codes and `410 Gone` for deactivated, expired, or soft-deleted links.

## Consequences

- Link edits, deactivations, deletions, and expirations take effect immediately for all visitors (subject only to the internal Redis cache invalidation guarantee).
- Analytics capture repeat visits reliably.
- Every redirect incurs a lightweight request to URLNest rather than being served from browser cache, which is acceptable and mitigated by the Redis cache-aside layer.
