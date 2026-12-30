# ADR-002: PostgreSQL as the Source of Truth

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

URLNest stores administrator credentials, active sessions, short URL mappings, raw click events, daily analytics aggregates, dimension breakdowns, unique visitor hashes, and application settings. The system requires ACID transactions (especially for idempotent event ingestion paired with aggregate upserts), relational integrity, and reliable backup/restore.

## Alternatives

1. **SQLite:** minimal setup, but lacks concurrent multi-process write ergonomics across API and worker, advisory locks, and native `pg_trgm` trigram search.
2. **MySQL / MariaDB:** solid relational database, though lacks PostgreSQL's `INSERT ... ON CONFLICT`, `pg_trgm` indexing ergonomics, and advisory lock features used for migrations.
3. **PostgreSQL (with Drizzle ORM):** strong ACID guarantees, transactional upserts, advisory locks for startup migrations, partial indexes, and `pg_trgm` substring search.

## Decision

Use PostgreSQL 17 as the sole authoritative store for all durable state, managed via forward-only Drizzle ORM migrations applied at startup under a PostgreSQL advisory lock.

## Consequences

- Anything stored in Redis is treated as ephemeral or derived and can be lost without losing link definitions or committed analytics.
- Single `pg_dump` / `pg_restore` workflow backs up and restores the entire platform state.
- Requires running a PostgreSQL container alongside the application in Docker Compose.
