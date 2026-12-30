#!/usr/bin/env bash
# Restores a PostgreSQL custom-format dump and flushes cached Redis short-link keys.

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: ./scripts/restore.sh <path-to-dump-file> [--yes]" >&2
  exit 1
fi

DUMP_FILE="$1"
CONFIRM="${2:-}"

if [[ ! -f "$DUMP_FILE" ]]; then
  echo "Error: dump file '$DUMP_FILE' does not exist." >&2
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ "$CONFIRM" != "--yes" ]]; then
  read -r -p "This overwrites the live database using '$DUMP_FILE'. Continue? [y/N] " REPLY
  if [[ ! "$REPLY" =~ ^[Yy]$ ]]; then
    echo "Aborted."
    exit 0
  fi
fi

PG_USER="${POSTGRES_USER:-urlnest}"
PG_DB="${POSTGRES_DB:-urlnest}"

if [[ -f .env ]]; then
  ENV_USER="$(grep -E '^POSTGRES_USER=' .env | tail -n1 | cut -d= -f2- | tr -d '[:space:]' || true)"
  ENV_DB="$(grep -E '^POSTGRES_DB=' .env | tail -n1 | cut -d= -f2- | tr -d '[:space:]' || true)"
  [[ -n "$ENV_USER" ]] && PG_USER="$ENV_USER"
  [[ -n "$ENV_DB" ]] && PG_DB="$ENV_DB"
fi

echo "Stopping application container..."
docker compose stop app

echo "Restoring PostgreSQL from ${DUMP_FILE}..."
docker compose exec -T postgres pg_restore -U "$PG_USER" -d "$PG_DB" --clean --if-exists --no-owner < "$DUMP_FILE"

echo "Clearing cached short links in Redis..."
docker compose exec -T redis sh -c "redis-cli --scan --pattern 'urlnest:url:*' | xargs -r redis-cli del" >/dev/null

echo "Starting application container..."
docker compose start app
echo "Restore complete."
