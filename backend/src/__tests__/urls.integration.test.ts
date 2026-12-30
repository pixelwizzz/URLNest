/**
 * Integration tests for URL management CRUD, Base62 collision retry, Redis cache-aside,
 * invalidation race protection, redirects, and PostgreSQL/Redis outage drills
 * against real PostgreSQL 17 and Redis 8 containers via Testcontainers.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { RedisContainer, type StartedRedisContainer } from "@testcontainers/redis";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import {
  ApiErrorBodySchema,
  AuthSessionResponseSchema,
  ListUrlsResponseSchema,
  UpdateUrlResponseSchema,
  UrlCacheEntrySchema,
  UrlObjectSchema,
} from "@urlnest/shared";
import { buildApp } from "../app.js";
import { createRedisClient, type RedisClient } from "../cache/redis-client.js";
import { createDatabaseClient, type DatabaseClient } from "../database/client.js";
import { runMigrations } from "../database/migrate.js";
import { sessions, urls, users } from "../database/schema.js";
import {
  createAuthRepository,
  createAuthService,
  createRateLimiter,
} from "../modules/auth/index.js";
import {
  buildUrlCacheKey,
  createUrlCache,
  createUrlRepository,
  createUrlService,
  encodeBase62,
} from "../modules/urls/index.js";

/** Public origin used for generated short URLs and Origin validation. */
const TEST_PUBLIC_BASE_URL = "https://urlnest.test";
const TEST_SETUP_TOKEN = "integration_setup_token_12345";

let pgContainer: StartedPostgreSqlContainer;
let redisContainer: StartedRedisContainer;
let database: DatabaseClient;
let redis: RedisClient;
let app: FastifyInstance;
let currentClockMs = 1_750_000_000_000;
let sessionCookie = "";
let csrfToken = "";

/** Helper performing setup + login to obtain an authenticated session cookie and CSRF token. */
async function setupAndLogin(): Promise<void> {
  await app.inject({
    method: "POST",
    url: "/api/v1/setup",
    headers: { origin: TEST_PUBLIC_BASE_URL },
    payload: {
      setupToken: TEST_SETUP_TOKEN,
      email: "admin@example.com",
      password: "StrongPassword!123",
    },
  });

  const loginRes = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    headers: { origin: TEST_PUBLIC_BASE_URL },
    payload: {
      email: "admin@example.com",
      password: "StrongPassword!123",
    },
  });

  const body = AuthSessionResponseSchema.parse(loginRes.json());
  csrfToken = body.csrfToken;

  const setCookie = String(loginRes.headers["set-cookie"]);
  const match = /^urlnest_session=([^;]+)/.exec(setCookie);
  if (!match?.[1]) throw new Error("Missing session cookie");
  sessionCookie = match[1];
}

beforeAll(async () => {
  // Boot real PostgreSQL 17 and Redis 8 containers in parallel.
  [pgContainer, redisContainer] = await Promise.all([
    new PostgreSqlContainer("postgres:17-alpine").start(),
    new RedisContainer("redis:8-alpine").start(),
  ]);

  database = createDatabaseClient(pgContainer.getConnectionUri());
  await runMigrations(database.pool);

  redis = createRedisClient(redisContainer.getConnectionUrl(), 250);

  const authService = createAuthService({
    repository: createAuthRepository(database.db),
    setupToken: TEST_SETUP_TOKEN,
    now: () => currentClockMs,
  });

  const urlService = createUrlService({
    repository: createUrlRepository(database.db),
    cache: createUrlCache(redis),
    publicBaseUrl: TEST_PUBLIC_BASE_URL,
    now: () => currentClockMs,
  });

  app = buildApp({
    config: { LOG_LEVEL: "silent", NODE_ENV: "test", TRUST_PROXY: undefined },
    healthProbes: {
      checkDatabase: () => database.ping(),
      checkRedis: () => redis.ping(),
      checkWorker: () => Promise.resolve({ status: "ok" }),
    },
    auth: {
      authService,
      rateLimiter: createRateLimiter({ maxAttempts: 50, windowMs: 60_000 }),
      publicBaseUrl: TEST_PUBLIC_BASE_URL,
      cookieSecure: true,
      docsPublic: true,
    },
    urls: {
      urlService,
      createRateLimiter: createRateLimiter({
        maxAttempts: 60,
        windowMs: 60_000,
        now: () => currentClockMs,
      }),
    },
  });
}, 90_000);

beforeEach(async () => {
  currentClockMs = 1_750_000_000_000;
  await database.db.delete(urls);
  await database.db.delete(sessions);
  await database.db.delete(users);
  await database.db.execute(sql`ALTER SEQUENCE urls_id_seq RESTART WITH 100000`);
  await setupAndLogin();
});

afterAll(async () => {
  if (app) await app.close();
  if (redis) await redis.close();
  if (database) await database.close();
  if (redisContainer) await redisContainer.stop();
  if (pgContainer) await pgContainer.stop();
});

describe("URL management, Base62 collisions, search, and pagination", () => {
  it("creates Base62 and custom links, retries on collisions, searches, paginates, and soft-deletes", async () => {
    // 1. Sequence starts at 100000 -> "Q0u".
    const first = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: { originalUrl: "https://example.com/alpha" },
    });
    expect(first.statusCode).toBe(201);
    const firstUrl = UrlObjectSchema.parse(first.json());
    expect(firstUrl.shortCode).toBe("Q0u");
    expect(firstUrl.shortUrl).toBe(`${TEST_PUBLIC_BASE_URL}/Q0u`);

    // 2. Pre-claim 100003 ("Q0x") as a custom alias so the next generated ID collides and retries.
    // (`custom` consumes seq 100001 and `dupAlias` consumes seq 100002 before failing.)
    const collidingCode = encodeBase62(100_003n);
    const custom = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: {
        originalUrl: "https://example.com/custom-target",
        alias: collidingCode,
      },
    });
    expect(custom.statusCode).toBe(201);

    // Duplicate custom alias must fail with 409 ALIAS_TAKEN.
    const dupAlias = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: {
        originalUrl: "https://example.com/other",
        alias: collidingCode,
      },
    });
    expect(dupAlias.statusCode).toBe(409);
    expect(ApiErrorBodySchema.parse(dupAlias.json()).error.code).toBe("ALIAS_TAKEN");

    // 3. Auto-generated URL hits 100003 ("Q0x"), collides, retries, and lands on 100004 ("Q0y").
    const retried = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: { originalUrl: "https://example.com/gamma" },
    });
    expect(retried.statusCode).toBe(201);
    expect(UrlObjectSchema.parse(retried.json()).shortCode).toBe(encodeBase62(100_004n));

    // 4. Trigram search finds matching destination URL.
    const searched = await app.inject({
      method: "GET",
      url: "/api/v1/urls?search=custom-target",
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    const searchBody = ListUrlsResponseSchema.parse(searched.json());
    expect(searchBody.items).toHaveLength(1);
    expect(searchBody.items[0]?.shortCode).toBe(collidingCode);

    // 5. Cursor pagination splits 3 items across pages of 2 and 1.
    const page1 = await app.inject({
      method: "GET",
      url: "/api/v1/urls?limit=2",
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    const page1Body = ListUrlsResponseSchema.parse(page1.json());
    expect(page1Body.items).toHaveLength(2);
    expect(page1Body.nextCursor).not.toBeNull();

    const page2 = await app.inject({
      method: "GET",
      url: `/api/v1/urls?limit=2&cursor=${page1Body.nextCursor}`,
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    const page2Body = ListUrlsResponseSchema.parse(page2.json());
    expect(page2Body.items).toHaveLength(1);
    expect(page2Body.nextCursor).toBeNull();

    // 6. Soft delete prevents reuse of the deleted code.
    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/urls/${firstUrl.id}`,
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
    });
    expect(delRes.statusCode).toBe(204);

    const reuseDeleted = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: { originalUrl: "https://example.com/reuse", alias: "Q0u" },
    });
    expect(reuseDeleted.statusCode).toBe(409);
  });
});

describe("Redirect, Redis cache-aside, invalidation race, and outage drills", () => {
  it("handles 302, HEAD, 404 negative cache clearing, 410 expiry/deactivation, and invalidation race", async () => {
    // Unknown code returns 404 and populates negative cache entry.
    const unknownRes = await app.inject({ method: "GET", url: "/missingAlias" });
    expect(unknownRes.statusCode).toBe(404);

    const negCachedRaw = await redis.get(buildUrlCacheKey("missingAlias"));
    expect(negCachedRaw).not.toBeNull();
    expect(UrlCacheEntrySchema.parse(JSON.parse(negCachedRaw ?? "{}")).state).toBe("missing");

    // Creating a link with that alias clears the negative cache so redirect immediately works.
    const futureExpiry = new Date(currentClockMs + 120_000).toISOString();
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: {
        originalUrl: "https://example.com/v1",
        alias: "missingAlias",
        expiresAt: futureExpiry,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = UrlObjectSchema.parse(createRes.json());
    expect(await redis.get(buildUrlCacheKey("missingAlias"))).toBeNull();

    // First redirect misses cache, fills Redis, and returns 302.
    const firstRedirect = await app.inject({ method: "GET", url: "/missingAlias" });
    expect(firstRedirect.statusCode).toBe(302);
    expect(firstRedirect.headers.location).toBe("https://example.com/v1");
    expect(firstRedirect.headers["cache-control"]).toBe("private, no-store");

    // HEAD request also returns 302 with Location and empty body.
    const headRedirect = await app.inject({ method: "HEAD", url: "/missingAlias" });
    expect(headRedirect.statusCode).toBe(302);
    expect(headRedirect.headers.location).toBe("https://example.com/v1");

    // PATCH updates destination and writes the 5s `invalidated` marker in Redis.
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/urls/${created.id}`,
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: { originalUrl: "https://example.com/v2" },
    });
    expect(patchRes.statusCode).toBe(200);

    const markerRaw = await redis.get(buildUrlCacheKey("missingAlias"));
    expect(UrlCacheEntrySchema.parse(JSON.parse(markerRaw ?? "{}")).state).toBe("invalidated");

    // Simulate a stale in-flight reader attempting SET NX while `invalidated` is present.
    const nxSucceeded = await redis.setExNx(
      buildUrlCacheKey("missingAlias"),
      3600,
      JSON.stringify({
        state: "active",
        urlId: created.id,
        originalUrl: "https://example.com/stale",
        expiresAt: futureExpiry,
      }),
    );
    expect(nxSucceeded).toBe(false);

    // Reader seeing `invalidated` queries PostgreSQL and serves the updated v2 destination.
    const updatedRedirect = await app.inject({ method: "GET", url: "/missingAlias" });
    expect(updatedRedirect.statusCode).toBe(302);
    expect(updatedRedirect.headers.location).toBe("https://example.com/v2");

    // Clear invalidation marker and warm the cache, then advance clock past expiresAt -> 410!
    await redis.del(buildUrlCacheKey("missingAlias"));
    const warmRes = await app.inject({ method: "GET", url: "/missingAlias" });
    expect(warmRes.statusCode).toBe(302);

    currentClockMs += 180_000;
    const expiredRes = await app.inject({ method: "GET", url: "/missingAlias" });
    expect(expiredRes.statusCode).toBe(410);
  });

  it("keeps redirecting when Redis is down and returns PATCH warning", async () => {
    const downRedis: RedisClient = {
      ping: () => Promise.resolve({ status: "down", detail: "ECONNREFUSED" }),
      checkWorkerHeartbeat: () => Promise.resolve({ status: "degraded" }),
      get: () => Promise.reject(new Error("Redis unavailable")),
      setEx: () => Promise.reject(new Error("Redis unavailable")),
      setExNx: () => Promise.reject(new Error("Redis unavailable")),
      del: () => Promise.reject(new Error("Redis unavailable")),
      xaddBounded: () => Promise.reject(new Error("Redis unavailable")),
      close: () => Promise.resolve(),
    };

    const outageService = createUrlService({
      repository: createUrlRepository(database.db),
      cache: createUrlCache(downRedis),
      publicBaseUrl: TEST_PUBLIC_BASE_URL,
      now: () => currentClockMs,
    });

    const outageApp = buildApp({
      config: { LOG_LEVEL: "silent", NODE_ENV: "test", TRUST_PROXY: undefined },
      healthProbes: {
        checkDatabase: () => database.ping(),
        checkRedis: () => downRedis.ping(),
        checkWorker: () => Promise.resolve({ status: "degraded" }),
      },
      urls: {
        urlService: outageService,
        createRateLimiter: createRateLimiter({ maxAttempts: 60, windowMs: 60_000 }),
      },
    });

    const adminRows = await database.db.select().from(users).limit(1);
    const created = await outageService.createUrl(adminRows[0]!.id, {
      originalUrl: "https://example.com/no-redis",
    });

    const redirectRes = await outageApp.inject({ method: "GET", url: `/${created.shortCode}` });
    expect(redirectRes.statusCode).toBe(302);
    expect(redirectRes.headers.location).toBe("https://example.com/no-redis");

    const updated = UpdateUrlResponseSchema.parse(
      await outageService.updateUrl(BigInt(created.id), {
        originalUrl: "https://example.com/no-redis-v2",
      }),
    );
    expect(updated.warning).toBeDefined();
    await outageApp.close();
  });

  it("redirects cached links when PostgreSQL is down and returns 503 on cache miss", async () => {
    const adminRows = await database.db.select().from(users).limit(1);
    const realService = createUrlService({
      repository: createUrlRepository(database.db),
      cache: createUrlCache(redis),
      publicBaseUrl: TEST_PUBLIC_BASE_URL,
      now: () => currentClockMs,
    });

    const cachedLink = await realService.createUrl(adminRows[0]!.id, {
      originalUrl: "https://example.com/cached-survives",
      alias: "cachedOk",
    });

    // Warm Redis via a normal redirect while PostgreSQL is up.
    const warm = await app.inject({ method: "GET", url: `/${cachedLink.shortCode}` });
    expect(warm.statusCode).toBe(302);

    // Build an app whose PostgreSQL pool is closed/unreachable, sharing the warm Redis cache.
    const brokenDb = createDatabaseClient("postgres://urlnest:bad@127.0.0.1:1/urlnest");
    const dbDownApp = buildApp({
      config: { LOG_LEVEL: "silent", NODE_ENV: "test", TRUST_PROXY: undefined },
      healthProbes: {
        checkDatabase: () => brokenDb.ping(50),
        checkRedis: () => redis.ping(),
        checkWorker: () => Promise.resolve({ status: "ok" }),
      },
      urls: {
        urlService: createUrlService({
          repository: createUrlRepository(brokenDb.db),
          cache: createUrlCache(redis),
          publicBaseUrl: TEST_PUBLIC_BASE_URL,
          now: () => currentClockMs,
        }),
        createRateLimiter: createRateLimiter({ maxAttempts: 60, windowMs: 60_000 }),
      },
    });

    // Warm-cached link still redirects 302 even with PostgreSQL down.
    const hitDuringOutage = await dbDownApp.inject({ method: "GET", url: "/cachedOk" });
    expect(hitDuringOutage.statusCode).toBe(302);
    expect(hitDuringOutage.headers.location).toBe("https://example.com/cached-survives");

    // Uncached link must return 503 DEPENDENCY_UNAVAILABLE.
    const missDuringOutage = await dbDownApp.inject({ method: "GET", url: "/uncachedMiss" });
    expect(missDuringOutage.statusCode).toBe(503);
    expect(ApiErrorBodySchema.parse(missDuringOutage.json()).error.code).toBe(
      "DEPENDENCY_UNAVAILABLE",
    );

    await dbDownApp.close();
    await brokenDb.close();
  });
});
