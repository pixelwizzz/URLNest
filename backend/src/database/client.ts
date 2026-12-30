/**
 * PostgreSQL pool, Drizzle ORM client, and bounded connectivity probe.
 */

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { DependencyCheck } from "@urlnest/shared";
import * as schema from "./schema.js";

/** Typed Drizzle database instance bound to URLNest's PostgreSQL schema. */
export type AppDatabase = NodePgDatabase<typeof schema>;

/** Interface describing PostgreSQL operations exposed to repositories and health checks. */
export interface DatabaseClient {
  /** Drizzle ORM instance for schema queries and transactions. */
  readonly db: AppDatabase;
  /** Underlying pg connection pool for advisory-locked migrations and lifecycle management. */
  readonly pool: Pool;
  /** Verifies PostgreSQL connectivity with a bounded SELECT 1 query. */
  ping(timeoutMs?: number): Promise<DependencyCheck>;
  /** Gracefully closes the underlying PostgreSQL connection pool. */
  close(): Promise<void>;
}

/** Default timeout in milliseconds for readiness database probes. */
const DEFAULT_DB_PING_TIMEOUT_MS = 1000;

/** Creates a PostgreSQL pool and Drizzle ORM client configured for URLNest. */
export function createDatabaseClient(
  databaseUrl: string,
  onPoolError?: (error: Error) => void,
): DatabaseClient {
  // Configure a bounded pool with short connection timeouts for fast readiness detection.
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 2_000,
  });

  // Prevent unhandled EventEmitter errors on idle clients from crashing API/worker processes during DB outages.
  pool.on("error", (error) => {
    onPoolError?.(error);
  });

  const db = drizzle(pool, { schema });

  return {
    db,
    pool,

    async ping(timeoutMs = DEFAULT_DB_PING_TIMEOUT_MS): Promise<DependencyCheck> {
      const startedAt = performance.now();
      let timer: NodeJS.Timeout | undefined;

      try {
        // Race the lightweight probe against an explicit timeout so /health/ready never hangs.
        await Promise.race([
          pool.query("SELECT 1"),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("database ping timeout")), timeoutMs);
          }),
        ]);

        const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
        return { status: "ok", latencyMs };
      } catch (error: unknown) {
        const detail = error instanceof Error ? error.message : "database error";
        return { status: "down", detail };
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    },

    async close(): Promise<void> {
      await pool.end();
    },
  };
}
