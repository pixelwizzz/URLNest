# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

1. **Primary — Daily link operator / self-hoster:** Individuals, developers, and small teams sharing one administrator account who create, search, filter, edit, deactivate, soft-delete, and monitor short links day to day.
2. **Primary (equal weight) — Technical evaluator / recruiter:** Engineers and hiring reviewers inspecting URLNest's architecture via the unauthenticated Preview Mode on `/` and the built-in `/docs` portal.

## Product Purpose

Provide a self-hosted URL shortener and analytics platform where redirects stay sub-millisecond and resilient even when Redis or the analytics worker is unavailable, while giving operators full ownership over link data, retention, and deployment.

## Positioning

- **Resilient redirect critical path:** Redis cache-aside with a 50ms fail-fast timeout and PostgreSQL fallback (`HTTP 302` with `Cache-Control: private, no-store`), decoupling analytics writes via Redis Streams (`urlnest:clicks`).
- **Privacy by default:** Visitor IP addresses are never stored in PostgreSQL, Redis, or logs; optional GeoIP country lookup runs in memory and discards the IP; unique visitors are estimated via a keyed HMAC-SHA256 first-party cookie (`un_vid`) and explicitly labeled as estimates.
- **Built-in live preview and engineering portal:** Unauthenticated visitors on `/` can explore interactive synthetic telemetry (`Preview Mode`) alongside six documentation sections and four interactive architecture schematics in `/docs`.

## Operating Context

- Packaged as a 3-container Docker Compose monolith (`app` running Fastify API + worker under `tini`, `postgres` 17, `redis` 8) with health probes (`/health/live`, `/health/ready`) and backup/restore scripts.
- Frontend is a React 19 + TypeScript + Vite SPA served by Fastify in production and via Vite dev server in development (`/` and `/app/*`, `/docs/*`, `/login`, `/setup`).
- Single-administrator model enforced in PostgreSQL via a singleton constraint and initialized once with `SETUP_TOKEN`; CSRF protection (`X-CSRF-Token`) and `HttpOnly` session cookies govern mutating management endpoints.

## Capabilities and Constraints

- **Must preserve behavior, routes, API calls, form field names, and data flows** across all routes: `/`, `/app`, `/app/links`, `/app/links/:id`, `/app/settings`, `/login`, `/setup`, `/docs`, `/docs/:sectionId`.
- **URL management:** Base62 codes (sequence ID >= 100000), optional custom aliases (3–32 chars), optional expiry (`expiresAt`), active/inactive toggle, soft delete without code reuse.
- **Analytics:** Total clicks, UTC daily timeseries, estimated unique visitors, device categories, browsers, referrer hosts, top URLs, recent activity, and optional country breakdown (hidden/flagged when GeoIP `.mmdb` is absent or tracking is disabled).
- **Operational states to handle honestly:** Loading skeletons, empty states (e.g., no links yet), inline error with retry, degraded Redis/worker health, GeoIP unconfigured, tracking disabled, and unauthenticated Preview Mode banner.
- **Light and dark theme support** persisted via `urlnest-theme` in `localStorage`.

## Brand Commitments

- Keep the **URLNest** product name and geometric node/arch brand mark concept.
- Keep the **route trace** signature product metaphor (`short link → cache → database → destination`) showing live/simulated path outcomes.
- Keep unauthenticated **Preview Mode** on `/` and the **6-section documentation portal** with interactive schematics on `/docs`.
- Maintain a **precise, technical, calm, confident** voice without fabricated metrics, fake testimonials, or marketing filler.

## Evidence on Hand

- Product specifications: `context/project-overview.md`, `context/ui-context.md`, `context/api-contracts.md`, `context/system-design.md`, `README.md`.
- Measured performance evidence: `docs/benchmark-report.md` (200 req/s k6 warm-cache benchmark: 0.00% errors, 1.16 ms median, 2.20 ms p95) and `docs/failure-recovery.md` chaos drills.
- Existing synthetic preview dataset: `frontend/src/services/preview-data.ts` (clearly labeled in UI as synthetic telemetry when signed out).
- **Absences (do not fabricate):** No customer testimonials, commercial pricing tiers, multi-tenant organizations, or external user counts exist.

## Product Principles

1. **Simple installation, minimal infrastructure** — 3 containers, zero external font/CDN runtime dependencies.
2. **Reliable redirection over analytics completeness** — redirects keep working even when Redis or the worker is down.
3. **Privacy and honest metrics** — never store IPs, mark visitor counts as estimates, and distinguish Preview Mode from live PostgreSQL/Redis state.
4. **Operational clarity** — fast scanability for daily operators and clear architectural storytelling for evaluators.

## Accessibility & Inclusion

- Keyboard operability across all navigation, drawers, `Ctrl/Cmd+K` command menu, forms, and interactive docs diagrams.
- Visible `:focus-visible` outlines, WCAG AA text contrast in both light and dark themes, color never used as the sole indicator, >= 44px touch targets on mobile, no horizontal scroll at 390px, and `prefers-reduced-motion` support.
