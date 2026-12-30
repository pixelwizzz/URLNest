#!/usr/bin/env bash
# Creates a custom-format PostgreSQL backup inside ./backups/ without interrupting redirects.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

mkdir -p backups
STAMP="$(date -u +%Y%m%d-%H%M%S)"
OUT_FILE="${1:-backups/urlnest-${STAMP}.dump}"

PG_USER="${POSTGRES_USER:-urlnest}"
PG_DB="${POSTGRES_DB:-urlnest}"

if [[ -f .env ]]; then
  ENV_USER="$(grep -E '^POSTGRES_USER=' .env | tail -n1 | cut -d= -f2- | tr -d '[:space:]' || true)"
  ENV_DB="$(grep -E '^POSTGRES_DB=' .env | tail -n1 | cut -d= -f2- | tr -d '[:space:]' || true)"
  [[ -n "$ENV_USER" ]] && PG_USER="$ENV_USER"
  [[ -n "$ENV_DB" ]] && PG_DB="$ENV_DB"
fi

docker compose exec -T postgres pg_dump -U "$PG_USER" -Fc "$PG_DB" > "$OUT_FILE"
echo "Backup written to ${OUT_FILE}"
echo "Reminder: back up .env separately so VISITOR_HASH_SECRET is preserved."
