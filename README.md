# URLNest

**A self-hosted URL management platform with asynchronous analytics.**

> Release `v1.0.0` (Phases 1–8 complete). Licensed under the [MIT License](./LICENSE).

## Interface & Architecture

| Live Routing Ledger (`/` — Paper Light)                      | Interactive GSAP Architecture Docs (`/docs` — Obsidian Dark)       |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| ![URLNest Live Dashboard](./docs/assets/dashboard-light.png) | ![URLNest GSAP Diagram Docs](./docs/assets/docs-diagrams-dark.png) |

- **Modular monolith**: Single Node.js + TypeScript application image (`shared`, `backend`, `frontend`) supervised under `tini`.
- **Source of truth**: PostgreSQL 17 (URLs, sessions, raw clicks, daily aggregates, retention settings).
- **Cache & asynchronous click stream**: Redis 8 (50ms timeout cache-aside + Redis Streams `urlnest:clicks` + dead-letter stream `urlnest:clicks:dlq`).
- **Interactive Portal**: Dashboard homepage at `/` (`Preview Mode` when signed out, live `/api/v1` when signed in) and documentation portal with GSAP + `diagram-design` schematics at `/docs`.
- **Engineering Docs**: [Architecture Decision Records](./docs/decisions/README.md) · [Benchmark Report](./docs/benchmark-report.md) · [Failure Recovery Runbook](./docs/failure-recovery.md).

## Quick Production Deployment (Docker Compose)

### Requirements

- Docker Engine / Docker Desktop with Compose v2 (`docker compose`)
- 2 GB RAM, 5 GB disk recommended

### One-Command Start

Linux / macOS:

```bash
./scripts/start.sh
```

Windows PowerShell:

```powershell
.\scripts\start.ps1
```

On first run, the start script checks Docker, generates `.env` with cryptographic secrets (`POSTGRES_PASSWORD`, `SETUP_TOKEN`, `VISITOR_HASH_SECRET`) without overwriting existing `.env` files, starts the 3-container stack (`app`, `postgres`, `redis`), waits for `/health/ready`, opens `http://localhost:3000/`, and prints the first-run `SETUP_TOKEN` for `/setup`.

> For public HTTPS deployments behind Caddy, Nginx, or Traefik, update `PUBLIC_BASE_URL`, set `COOKIE_SECURE=true`, and configure `TRUST_PROXY` in `.env`, then run `docker compose up -d`.

### Backup, Restore & Updates

```bash
# Linux / macOS
./scripts/backup.sh
./scripts/restore.sh backups/urlnest-YYYYMMDD-HHMMSS.dump
```

```powershell
# Windows PowerShell (binary-safe via docker compose cp)
.\scripts\backup.ps1
.\scripts\restore.ps1 -DumpFile .\backups\urlnest-YYYYMMDD-HHMMSS.dump
```

To update to a new release tag, back up PostgreSQL first, update `URLNEST_VERSION` in `.env`, and run:

```bash
docker compose pull && docker compose up -d
```

To build locally instead of pulling from Docker Hub, run `docker compose up -d --build`.

## Local Development

### Requirements

- Node.js 24+
- pnpm 11+
- Docker with Compose v2

### Commands

```bash
# 1. Start PostgreSQL and Redis for development
docker compose -f docker-compose.dev.yml up -d

# 2. Configure local environment
cp .env.example .env

# 3. Install dependencies
pnpm install

# 4. Build all workspaces
pnpm build

# 5. Run checks and tests
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test

# 6. Start the API + worker dev server (or frontend standalone via `pnpm --filter @urlnest/frontend dev`)
pnpm dev
```

### Health Endpoints

- `GET /health/live` — returns `200` when the API process responds.
- `GET /health/ready` — verifies PostgreSQL, Redis, and worker heartbeat (`200` when database is healthy; `degraded` status with `200` if Redis/worker is unavailable; `503` if PostgreSQL is unavailable).
