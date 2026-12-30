# ADR-009: Combined Application Image and Supervisor

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

URLNest runs two runtime responsibilities: the HTTP API (serving redirects, management APIs, dashboard, and docs) and the background analytics worker (consuming Redis Streams and running retention cleanup). We want a three-container deployment (`app`, `postgres`, `redis`) without asking operators to manage a fourth application container or external process manager image.

## Alternatives

1. **Separate API and worker Docker images:** clean process isolation, but adds a fourth container, duplicate image builds, and extra Compose coordination.
2. **Run API and worker in the same Node.js event loop:** risks analytics batch spikes or worker crashes affecting redirect latency and stability.
3. **One application image with a lightweight Node supervisor under `tini`:** `tini` runs as PID 1 (handling zombies and signals), spawning a small Node supervisor that manages separate API and worker child processes.

## Decision

Build a single multi-stage production image containing the API, worker, supervisor, and built frontend assets. Run `tini` as PID 1 to manage a lightweight Node supervisor (`supervisor.ts`). If either child process exits unexpectedly, or if the worker fails to refresh `urlnest:worker:heartbeat` while Redis is reachable, the supervisor stops the other process and exits non-zero so Docker restarts the container. On `SIGTERM`, both processes drain gracefully within a 20-second deadline.

## Consequences

- Operators still manage only three containers while preserving process isolation between HTTP redirects and background analytics work.
- The API and worker never import each other directly; they communicate exclusively through Redis and PostgreSQL.
- In Phase 1 (before the analytics worker is implemented), the minimal production image runs the API server directly under `tini`, transitioning to `supervisor.ts` when the worker is introduced in Phase 4.
