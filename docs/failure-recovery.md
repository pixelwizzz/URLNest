# URLNest Failure Recovery & Operational Runbook

All failure modes below were verified against the live 3-container Docker Compose deployment (`urlnest/urlnest:1.0.0`, `postgres:17-alpine`, `redis:8-alpine`).

## Verified Failure Drills

| Scenario                                             | Expected Behavior                                                                                        | Verified Outcome                                                                                                                                                                       |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Redis down** (`docker compose stop redis`)         | Redirects fall back to PostgreSQL (`302`); `/health/ready` reports `200` `degraded`                      | `GET /launch-docs` returned `302`; `/health/ready` returned `200` (`status: "degraded"`, `redis: "down"`, `worker: "degraded"`); recovered automatically to `ok` when Redis restarted. |
| **PostgreSQL down** (`docker compose stop postgres`) | Cached links keep returning `302`; uncached links and `/health/ready` return `503`; processes stay alive | Cached `/launch-docs` returned `302`; uncached `/uncached99` returned `503`; `/health/ready` returned `503` (`database: "down"`); recovered to `200` `ok` when Postgres restarted.     |
| **Worker process killed** (`kill -9 <worker_pid>`)   | Supervisor exits non-zero; Docker restarts the container cleanly                                         | Supervisor logged exit, stopped `app`, Docker restarted the container, and `/health/ready` returned `200` `ok`.                                                                        |
| **Backup & restore round-trip**                      | Backup restores links and analytics onto a wiped database; cache keys flushed                            | After `TRUNCATE ... CASCADE` (`GET /repo` → `404`), `pg_restore` + `urlnest:url:*` cache flush restored `GET /repo` and `GET /launch-docs` to `302`.                                   |

## Diagnostic & Recovery Procedures

### 1. Inspect Application & Worker Health

```bash
curl -fsS http://127.0.0.1:3000/health/ready
docker compose logs --tail 100 app
```

### 2. Inspect Redis Stream Backlog & Dead-Letter Queue (`urlnest:clicks:dlq`)

```bash
# Check pending stream length and dead-letter queue count
docker compose exec -T redis redis-cli XLEN urlnest:clicks
docker compose exec -T redis redis-cli XLEN urlnest:clicks:dlq
docker compose exec -T redis redis-cli XPENDING urlnest:clicks analytics
```

If malformed payloads appear in `urlnest:clicks:dlq`, inspect them with `XRANGE urlnest:clicks:dlq - + COUNT 10`. Transient PostgreSQL outages pause the worker with exponential backoff (up to `30s`) and do **not** push valid events to the DLQ.

### 3. Backup & Restore

- **Linux / macOS:** `./scripts/backup.sh` and `./scripts/restore.sh backups/<file>.dump`
- **Windows PowerShell:** `.\scripts\backup.ps1` and `.\scripts\restore.ps1 -DumpFile .\backups\<file>.dump`

Always flush `urlnest:url:*` keys in Redis after restoring PostgreSQL so cached redirects never reflect pre-restore state. The restore scripts handle this automatically.

### 4. Security & Dependency Notes

- **Container hardening:** `app` runs as unprivileged user `urlnest` under `tini` with `read_only: true`, `cap_drop: [ALL]`, and `no-new-privileges:true`.
- **Dependency audit (`pnpm audit --prod`):** Upgraded `drizzle-orm` (`^0.45.2`) and `@fastify/static` (`^10.1.2`), clearing 8 of 9 advisories. One `high` advisory remains in `zod <4.6.6` because `@asteasolutions/zod-to-openapi` (`^7.3.0`) targets Zod v3; Fastify enforces a bounded payload limit and all Zod schemas enforce strict max lengths.
