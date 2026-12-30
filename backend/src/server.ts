/**
 * API server entry point: validates configuration, applies PostgreSQL migrations under
 * an advisory lock, initializes clients and services, and handles graceful shutdown.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "./config/env.js";
import { resolveFrontendDistDir } from "./api/routes/spa.js";
import { createLogger } from "./config/logger.js";
import { createDatabaseClient } from "./database/client.js";
import { runMigrations } from "./database/migrate.js";
import { createRedisClient } from "./cache/redis-client.js";
import { createClickEventPublisher } from "./events/stream-publisher.js";
import {
  createAnalyticsRepository,
  createAnalyticsService,
  createGeoIpLookup,
} from "./modules/analytics/index.js";
import {
  createAuthRepository,
  createAuthService,
  createRateLimiter,
} from "./modules/auth/index.js";
import { createSettingsRepository, createSettingsService } from "./modules/settings/index.js";
import { createUrlCache, createUrlRepository, createUrlService } from "./modules/urls/index.js";
import { buildApp } from "./app.js";

/** Maximum wait time before forcing process exit during shutdown. */
const SHUTDOWN_TIMEOUT_MS = 20_000;

/** Login and setup brute-force limit: 5 attempts per 15 minutes per IP. */
const AUTH_RATE_LIMIT_MAX_ATTEMPTS = 5;
const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

/** URL creation limit: 60 links per minute per IP. */
const URL_CREATE_RATE_LIMIT_MAX_ATTEMPTS = 60;
const URL_CREATE_RATE_LIMIT_WINDOW_MS = 60 * 1000;

/** Boots the URLNest API process and registers SIGINT/SIGTERM shutdown hooks. */
async function main(): Promise<void> {
  // Validate environment variables first so invalid config fails immediately.
  const config = parseEnv(process.env);
  const logger = createLogger(config);

  logger.info(
    {
      nodeEnv: config.NODE_ENV,
      host: config.HOST,
      port: config.APP_PORT,
      publicBaseUrl: config.PUBLIC_BASE_URL,
      docsPublic: config.DOCS_PUBLIC,
      visitorTracking: config.VISITOR_TRACKING,
      cookieSecure: config.COOKIE_SECURE,
      redisTimeoutMs: config.REDIS_TIMEOUT_MS,
      geoIpConfigured: config.GEOIP_DB_PATH !== undefined,
    },
    "Starting URLNest API server",
  );

  // Initialize PostgreSQL and Redis clients; apply migrations before accepting traffic.
  const database = createDatabaseClient(config.DATABASE_URL, (error) => {
    logger.warn({ reason: error.message }, "PostgreSQL pool client error");
  });
  await runMigrations(database.pool);
  logger.info("Database migrations verified");

  const redis = createRedisClient(config.REDIS_URL, config.REDIS_TIMEOUT_MS);
  const geoIp = await createGeoIpLookup(config.GEOIP_DB_PATH);

  const authRepository = createAuthRepository(database.db);
  const authService = createAuthService({
    repository: authRepository,
    setupToken: config.SETUP_TOKEN,
  });
  const authRateLimiter = createRateLimiter({
    maxAttempts: AUTH_RATE_LIMIT_MAX_ATTEMPTS,
    windowMs: AUTH_RATE_LIMIT_WINDOW_MS,
  });

  const urlRepository = createUrlRepository(database.db);
  const urlCache = createUrlCache(redis);
  const urlService = createUrlService({
    repository: urlRepository,
    cache: urlCache,
    publicBaseUrl: config.PUBLIC_BASE_URL,
    logger,
  });
  const urlCreateRateLimiter = createRateLimiter({
    maxAttempts: URL_CREATE_RATE_LIMIT_MAX_ATTEMPTS,
    windowMs: URL_CREATE_RATE_LIMIT_WINDOW_MS,
  });

  const clickPublisher = createClickEventPublisher({
    redis,
    geoIp,
    visitorHashSecret: config.VISITOR_HASH_SECRET,
    visitorTracking: config.VISITOR_TRACKING,
    cookieSecure: config.COOKIE_SECURE,
    logger,
  });

  const settingsService = createSettingsService({
    repository: createSettingsRepository(database.db),
  });
  const analyticsService = createAnalyticsService({
    repository: createAnalyticsRepository(database.db),
    settingsService,
    publicBaseUrl: config.PUBLIC_BASE_URL,
    visitorTracking: config.VISITOR_TRACKING,
  });

  const staticDir = resolveFrontendDistDir(path.dirname(fileURLToPath(import.meta.url)));

  const app = buildApp({
    config,
    ...(staticDir ? { staticDir } : {}),
    healthProbes: {
      checkDatabase: () => database.ping(),
      checkRedis: () => redis.ping(),
      checkWorker: () => redis.checkWorkerHeartbeat(),
    },
    auth: {
      authService,
      rateLimiter: authRateLimiter,
      publicBaseUrl: config.PUBLIC_BASE_URL,
      cookieSecure: config.COOKIE_SECURE,
      docsPublic: config.DOCS_PUBLIC,
    },
    urls: {
      urlService,
      createRateLimiter: urlCreateRateLimiter,
      clickPublisher,
    },
    analytics: {
      analyticsService,
      settingsService,
    },
  });

  // Guard against duplicate shutdown signals while draining connections.
  let isShuttingDown = false;

  /** Gracefully stops HTTP server, Redis, and PostgreSQL within SHUTDOWN_TIMEOUT_MS. */
  async function shutdown(signal: string): Promise<void> {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info({ signal }, "Shutting down URLNest API server");

    const forceTimer = setTimeout(() => {
      logger.error("Forced shutdown after drain timeout");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceTimer.unref();

    try {
      await app.close();
      await redis.close();
      await database.close();
      clearTimeout(forceTimer);
      logger.info("Shutdown complete");
      process.exit(0);
    } catch (error: unknown) {
      logger.error({ err: error }, "Error during graceful shutdown");
      process.exit(1);
    }
  }

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });

  await app.listen({ host: config.HOST, port: config.APP_PORT });
}

main().catch((error: unknown) => {
  // Use stderr directly here because config/logger initialization may have failed.
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
