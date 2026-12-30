/**
 * Forward-only Drizzle migration runner serialized with a PostgreSQL advisory lock
 * so concurrent startups cannot apply migrations simultaneously.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Pool } from "pg";

/** Stable 64-bit advisory lock ID reserved for URLNest schema migrations. */
const MIGRATION_ADVISORY_LOCK_ID = 8_472_910_451;

/** Resolves the bundled drizzle SQL migrations folder relative to compiled or source files. */
export function resolveDefaultMigrationsFolder(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(currentDir, "../../drizzle");
}

/**
 * Acquires a PostgreSQL session advisory lock on a single pooled connection,
 * applies any pending forward-only Drizzle migrations, and always releases the lock.
 */
export async function runMigrations(
  pool: Pool,
  migrationsFolder = resolveDefaultMigrationsFolder(),
): Promise<void> {
  // Hold a single connection across lock -> migrate -> unlock because session locks are connection-scoped.
  const client = await pool.connect();
  let hasLock = false;

  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_ADVISORY_LOCK_ID]);
    hasLock = true;

    const db = drizzle(client);
    await migrate(db, { migrationsFolder });
  } finally {
    if (hasLock) {
      try {
        await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_ADVISORY_LOCK_ID]);
      } finally {
        client.release();
      }
    } else {
      client.release();
    }
  }
}
