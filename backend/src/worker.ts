/**
 * Standalone analytics worker entry point (`worker.ts`).
 * Never imports API/Fastify code; communicates solely via Redis Streams and PostgreSQL.
 */

import { parseEnv } from "./config/env.js";
import { createLogger } from "./config/logger.js";
import { createWorkerRedisClient } from "./cache/redis-client.js";
import { createDatabaseClient } from "./database/client.js";
import { runMigrations } from "./database/migrate.js";
import { startStreamConsumer } from "./events/stream-consumer.js";

/** Maximum wait time before forcing worker exit during shutdown. */
const SHUTDOWN_TIMEOUT_MS = 20_000;

/** Boots the analytics worker process and handles SIGTERM/SIGINT graceful draining. */
async function main(): Promise<void> {
  const config = parseEnv(process.env);
  const logger = createLogger(config);

  logger.info({ nodeEnv: config.NODE_ENV }, "Starting URLNest analytics worker");

  const database = createDatabaseClient(config.DATABASE_URL, (error) => {
    logger.warn({ reason: error.message }, "PostgreSQL pool client error");
  });
  await runMigrations(database.pool);

  const redis = createWorkerRedisClient(config.REDIS_URL);
  const consumer = await startStreamConsumer({
    db: database.db,
    redis,
    logger,
  });

  let isShuttingDown = false;

  /** Stops consuming new events, finishes the active batch, and closes connections. */
  async function shutdown(signal: string): Promise<void> {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info({ signal }, "Shutting down URLNest analytics worker");
    const forceTimer = setTimeout(() => {
      logger.error("Forced worker shutdown after drain timeout");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceTimer.unref();

    try {
      await consumer.stop();
      await redis.close();
      await database.close();
      clearTimeout(forceTimer);
      logger.info("Worker shutdown complete");
      process.exit(0);
    } catch (error: unknown) {
      logger.error({ err: error }, "Error during worker shutdown");
      process.exit(1);
    }
  }

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
