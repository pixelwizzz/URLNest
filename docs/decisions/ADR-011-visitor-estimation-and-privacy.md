# ADR-011: Visitor Estimation and Privacy

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

URLNest provides unique-visitor and country analytics while upholding strict user privacy: visitor IP addresses must never be persisted or queued in Redis Streams, and administrators need a way to disable visitor tracking cookies where local regulations require it.

## Alternatives

1. **Store raw or daily-salted IP hashes:** still processes or derives persistent identifiers from IPs, increasing privacy/compliance risk and miscounting visitors behind shared NATs or mobile networks.
2. **No unique visitor metric at all:** leaves a key analytics feature unfulfilled.
3. **Optional first-party random cookie (`un_vid`) hashed with HMAC-SHA256 (`VISITOR_HASH_SECRET`):** avoids storing IPs anywhere while enabling estimated unique visitor counts over arbitrary date ranges via `DISTINCT visitor_hash` in `daily_visitors`.

## Decision

- Never store raw IP addresses in PostgreSQL, Redis, or application logs. If `GEOIP_DB_PATH` is configured, resolve the two-letter country code in memory in the API process and immediately discard the IP before publishing the stream event.
- Issue a random first-party cookie `un_vid` (`HttpOnly`, `SameSite=Lax`, `Path=/`, 1-year expiry) when `VISITOR_TRACKING=true`, and store only `HMAC-SHA256(VISITOR_HASH_SECRET, un_vid)` as `visitor_hash`.
- Store daily unique visitor hashes in `daily_visitors` and compute range totals using `COUNT(DISTINCT visitor_hash)` (never summing daily counts). Prune `click_events` and `daily_visitors` according to configurable retention windows (default 90 days), and clearly label unique visitor metrics in the UI as estimates (and `null` outside retention or when tracking is disabled).

## Consequences

- Zero IP addresses are stored at rest or in transit inside queues/logs.
- Cookie-clearing browsers or privacy extensions may inflate estimated unique counts slightly, which is transparently communicated in the dashboard (`uniqueIsEstimate: true`).
- Rotating `VISITOR_HASH_SECRET` invalidates linkability with historical visitor hashes, treating returning visitors as new.
