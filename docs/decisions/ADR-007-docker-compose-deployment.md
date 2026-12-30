# ADR-007: Docker Compose Deployment

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

A core product goal is that an operator who knows basic Docker can install and run URLNest without knowing Node.js, PostgreSQL, or Redis internals, and can back up or restore data reliably.

## Alternatives

1. **Kubernetes manifests / Helm charts:** overly complex for single-node self-hosting and out of scope for v1.0.
2. **Bare-metal systemd scripts:** ties setup to specific Linux distributions and complicates cross-platform local testing on macOS and Windows.
3. **Docker Compose v2 with three services (`app`, `postgres`, `redis`):** declarative, reproducible across Linux, macOS, and Windows, isolates database and cache on an internal Docker network (only `app` binds `127.0.0.1:3000` by default), and persists state in named volumes.

## Decision

Package and distribute URLNest as a three-container Docker Compose stack (`app`, `postgres:17-alpine`, `redis:8-alpine`) with a separate `docker-compose.dev.yml` for local development dependencies. Public TLS termination is delegated to the operator's reverse proxy (Caddy, Nginx, or Traefik) outside the Compose stack.

## Consequences

- Operators deploy, upgrade, and back up with standard `docker compose` commands and provided `start.sh` / `start.ps1` scripts.
- PostgreSQL and Redis ports are never exposed to the public host in production Compose.
- Scaling horizontally across multiple nodes is out of scope for v1.0.
