/**
 * Integration tests and failure drills for the Phase 4 analytics pipeline against
 * real PostgreSQL 17 and Redis 8 containers via Testcontainers.
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { RedisContainer, type StartedRedisContainer } from "@testcontainers/redis";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import {
  ANALYTICS_CONSUMER_GROUP,
  AnalyticsBreakdownResponseSchema,
  AnalyticsRecentResponseSchema,
  AnalyticsSummaryResponseSchema,
  AnalyticsTimeseriesResponseSchema,
  AnalyticsTopUrlsResponseSchema,
  AppSettingsResponseSchema,
  AuthSessionResponseSchema,
  CLICKS_DLQ_STREAM_KEY,
  CLICKS_STREAM_KEY,
  ClickEventV1Schema,
  ListUrlsResponseSchema,
  UrlObjectSchema,
  type ClickEventV1,
} from "@urlnest/shared";
import { buildApp } from "../app.js";
import {
  createRedisClient,
  createWorkerRedisClient,
  type RedisClient,
  type WorkerRedisClient,
} from "../cache/redis-client.js";
import { createDatabaseClient, type DatabaseClient } from "../database/client.js";
import { runMigrations } from "../database/migrate.js";
import {
  appSettings,
  clickEvents,
  dailyAnalytics,
  dailyDimensionAnalytics,
  dailyVisitors,
  sessions,
  urls,
  users,
} from "../database/schema.js";
import { createClickEventPublisher } from "../events/stream-publisher.js";
import {
  createAnalyticsRepository,
  createAnalyticsService,
  createGeoIpLookup,
} from "../modules/analytics/index.js";
import {
  createAuthRepository,
  createAuthService,
  createRateLimiter,
} from "../modules/auth/index.js";
import { createSettingsRepository, createSettingsService } from "../modules/settings/index.js";
import { createUrlCache, createUrlRepository, createUrlService } from "../modules/urls/index.js";
import { processClickBatch } from "../worker/click-processor.js";
import { runRetentionCleanup } from "../worker/retention-job.js";

const TEST_PUBLIC_BASE_URL = "https://urlnest.test";
const TEST_SETUP_TOKEN = "integration_setup_token_12345";
const TEST_VISITOR_SECRET = "0123456789abcdef0123456789abcdef";

let pgContainer: StartedPostgreSqlContainer;
let redisContainer: StartedRedisContainer;
let database: DatabaseClient;
let apiRedis: RedisClient;
let workerRedis: WorkerRedisClient;
let app: FastifyInstance;
let currentClockMs = Date.parse("2026-12-29T12:00:00.000Z");
let sessionCookie = "";
let csrfToken = "";

/** Helper creating the singleton admin and logging in. */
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
    payload: { email: "admin@example.com", password: "StrongPassword!123" },
  });

  const body = AuthSessionResponseSchema.parse(loginRes.json());
  csrfToken = body.csrfToken;
  const match = /^urlnest_session=([^;]+)/.exec(String(loginRes.headers["set-cookie"]));
  if (!match?.[1]) throw new Error("Missing session cookie");
  sessionCookie = match[1];
}

/** Helper building a sample ClickEventV1 payload. */
function makeClickEvent(overrides: Partial<ClickEventV1> = {}): ClickEventV1 {
  return {
    eventId: randomUUID(),
    eventType: "url.clicked",
    schemaVersion: 1,
    urlId: "100000",
    shortCode: "Q0u",
    occurredAt: new Date(currentClockMs).toISOString(),
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    referrerHost: "news.ycombinator.com",
    country: "IN",
    visitorHash: "b".repeat(64),
    ...overrides,
  };
}

beforeAll(async () => {
  [pgContainer, redisContainer] = await Promise.all([
    new PostgreSqlContainer("postgres:17-alpine").start(),
    new RedisContainer("redis:8-alpine").start(),
  ]);

  database = createDatabaseClient(pgContainer.getConnectionUri());
  await runMigrations(database.pool);

  apiRedis = createRedisClient(redisContainer.getConnectionUrl(), 250);
  workerRedis = createWorkerRedisClient(redisContainer.getConnectionUrl());
  const geoIp = await createGeoIpLookup(undefined);

  const authService = createAuthService({
    repository: createAuthRepository(database.db),
    setupToken: TEST_SETUP_TOKEN,
    now: () => currentClockMs,
  });

  const urlService = createUrlService({
    repository: createUrlRepository(database.db),
    cache: createUrlCache(apiRedis),
    publicBaseUrl: TEST_PUBLIC_BASE_URL,
    now: () => currentClockMs,
  });

  const clickPublisher = createClickEventPublisher({
    redis: apiRedis,
    geoIp,
    visitorHashSecret: TEST_VISITOR_SECRET,
    visitorTracking: true,
    cookieSecure: true,
    now: () => currentClockMs,
  });

  const settingsService = createSettingsService({
    repository: createSettingsRepository(database.db),
    now: () => currentClockMs,
  });
  const analyticsService = createAnalyticsService({
    repository: createAnalyticsRepository(database.db),
    settingsService,
    publicBaseUrl: TEST_PUBLIC_BASE_URL,
    visitorTracking: true,
    now: () => currentClockMs,
  });

  app = buildApp({
    config: { LOG_LEVEL: "silent", NODE_ENV: "test", TRUST_PROXY: undefined },
    healthProbes: {
      checkDatabase: () => database.ping(),
      checkRedis: () => apiRedis.ping(),
      checkWorker: () => apiRedis.checkWorkerHeartbeat(),
    },
    auth: {
      authService,
      rateLimiter: createRateLimiter({ maxAttempts: 50, windowMs: 60_000 }),
      publicBaseUrl: TEST_PUBLIC_BASE_URL,
      cookieSecure: true,
    },
    urls: {
      urlService,
      createRateLimiter: createRateLimiter({ maxAttempts: 60, windowMs: 60_000 }),
      clickPublisher,
    },
    analytics: {
      analyticsService,
      settingsService,
    },
  });
}, 90_000);

beforeEach(async () => {
  currentClockMs = Date.parse("2026-12-29T12:00:00.000Z");
  await database.db.delete(dailyVisitors);
  await database.db.delete(dailyDimensionAnalytics);
  await database.db.delete(dailyAnalytics);
  await database.db.delete(clickEvents);
  await database.db.delete(urls);
  await database.db.delete(sessions);
  await database.db.delete(users);
  await database.db.delete(appSettings);
  await database.db.execute(sql`ALTER SEQUENCE urls_id_seq RESTART WITH 100000`);
  await workerRedis.ensureConsumerGroup(CLICKS_STREAM_KEY, ANALYTICS_CONSUMER_GROUP);
  // Drain any leftover stream/DLQ entries between scenarios.
  const leftover = await workerRedis.readGroup(
    CLICKS_STREAM_KEY,
    ANALYTICS_CONSUMER_GROUP,
    "cleaner",
    100,
    10,
  );
  if (leftover.length > 0) {
    await workerRedis.ack(
      CLICKS_STREAM_KEY,
      ANALYTICS_CONSUMER_GROUP,
      leftover.map((e) => e.id),
    );
  }
  await setupAndLogin();
});

afterAll(async () => {
  if (app) await app.close();
  if (workerRedis) await workerRedis.close();
  if (apiRedis) await apiRedis.close();
  if (database) await database.close();
  if (redisContainer) await redisContainer.stop();
  if (pgContainer) await pgContainer.stop();
});

describe("Click publisher, worker idempotency, DLQ, and outage drills", () => {
  it("publishes ClickEventV1 without IP on GET /:code, skips HEAD, and deduplicates duplicates", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: { originalUrl: "https://example.com/pipeline" },
    });
    const created = UrlObjectSchema.parse(createRes.json());

    // HEAD redirect must NOT publish any event.
    const headRes = await app.inject({ method: "HEAD", url: `/${created.shortCode}` });
    expect(headRes.statusCode).toBe(302);
    expect(
      await workerRedis.readGroup(CLICKS_STREAM_KEY, ANALYTICS_CONSUMER_GROUP, "c1", 10, 10),
    ).toHaveLength(0);

    // GET redirect sets `un_vid` cookie and emits an IP-free ClickEventV1.
    const getRes = await app.inject({
      method: "GET",
      url: `/${created.shortCode}`,
      remoteAddress: "203.0.113.77",
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        referer: "https://github.com/trending?since=daily",
      },
    });
    expect(getRes.statusCode).toBe(302);
    expect(String(getRes.headers["set-cookie"])).toContain("un_vid=");

    const entries = await workerRedis.readGroup(
      CLICKS_STREAM_KEY,
      ANALYTICS_CONSUMER_GROUP,
      "c1",
      10,
      10,
    );
    expect(entries).toHaveLength(1);
    const rawPayload = entries[0]?.fields.payload ?? "";
    expect(rawPayload).not.toContain("203.0.113.77");
    const event = ClickEventV1Schema.parse(JSON.parse(rawPayload));
    expect(event.referrerHost).toBe("github.com");
    expect(event.visitorHash).toMatch(/^[a-f0-9]{64}$/);

    // Process once, then re-deliver the exact same eventId to verify idempotency.
    const firstBatch = await processClickBatch(entries, { db: database.db, redis: workerRedis });
    expect(firstBatch).toEqual({ ackedCount: 1, insertedCount: 1, duplicateCount: 0, dlqCount: 0 });

    const duplicateEntry = { id: "9999999999999-0", fields: { payload: rawPayload } };
    const secondBatch = await processClickBatch([duplicateEntry], {
      db: database.db,
      redis: workerRedis,
    });
    expect(secondBatch).toEqual({
      ackedCount: 1,
      insertedCount: 0,
      duplicateCount: 1,
      dlqCount: 0,
    });

    const summary = AnalyticsSummaryResponseSchema.parse(
      (
        await app.inject({
          method: "GET",
          url: "/api/v1/analytics/summary",
          headers: { cookie: `urlnest_session=${sessionCookie}` },
        })
      ).json(),
    );
    expect(summary.totalClicks).toBe(1);
    expect(summary.uniqueVisitors).toBe(1);
  });

  it("dead-letters invalid events, reclaims idle messages, and backs off on DB outages", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: { originalUrl: "https://example.com/dlq-test" },
    });
    const created = UrlObjectSchema.parse(createRes.json());

    const dlqBefore = await workerRedis.xlen(CLICKS_DLQ_STREAM_KEY);

    // 1. Poison-pill malformed JSON goes straight to DLQ and is ACKed.
    await apiRedis.xaddBounded(CLICKS_STREAM_KEY, 1000, { payload: "{not-json" });
    const badEntries = await workerRedis.readGroup(
      CLICKS_STREAM_KEY,
      ANALYTICS_CONSUMER_GROUP,
      "c-bad",
      10,
      10,
    );
    const badResult = await processClickBatch(badEntries, { db: database.db, redis: workerRedis });
    expect(badResult.dlqCount).toBe(1);
    expect(await workerRedis.xlen(CLICKS_DLQ_STREAM_KEY)).toBe(dlqBefore + 1);

    // 2. Valid event read by a dead consumer while DB is down must NOT go to DLQ.
    const validEvent = makeClickEvent({ urlId: created.id, shortCode: created.shortCode });
    await apiRedis.xaddBounded(CLICKS_STREAM_KEY, 1000, { payload: JSON.stringify(validEvent) });
    const pendingEntries = await workerRedis.readGroup(
      CLICKS_STREAM_KEY,
      ANALYTICS_CONSUMER_GROUP,
      "dead-worker",
      10,
      10,
    );
    expect(pendingEntries).toHaveLength(1);

    const brokenDb = createDatabaseClient("postgres://urlnest:bad@127.0.0.1:1/urlnest");
    await expect(
      processClickBatch(pendingEntries, { db: brokenDb.db, redis: workerRedis }),
    ).rejects.toThrow();
    await brokenDb.close();
    expect(await workerRedis.xlen(CLICKS_DLQ_STREAM_KEY)).toBe(dlqBefore + 1);

    // 3. After idle time (> 15 ms in test), healthy worker reclaims via XAUTOCLAIM and commits.
    await new Promise((resolve) => setTimeout(resolve, 25));
    const reclaimed = await workerRedis.autoClaim(
      CLICKS_STREAM_KEY,
      ANALYTICS_CONSUMER_GROUP,
      "healthy-worker",
      10,
      10,
    );
    expect(reclaimed).toHaveLength(1);
    const recovered = await processClickBatch(reclaimed, { db: database.db, redis: workerRedis });
    expect(recovered.insertedCount).toBe(1);

    // 4. Exceeding WORKER_MAX_DELIVERIES (> 5) sends message to DLQ.
    const overLimitId = "8888888888888-0";
    const overResult = await processClickBatch(
      [
        {
          id: overLimitId,
          fields: { payload: JSON.stringify(makeClickEvent({ urlId: created.id })) },
        },
      ],
      {
        db: database.db,
        redis: workerRedis,
        deliveryCounts: new Map([[overLimitId, 6]]),
      },
    );
    expect(overResult.dlqCount).toBe(1);
    expect(await workerRedis.xlen(CLICKS_DLQ_STREAM_KEY)).toBe(dlqBefore + 2);
  });

  it("queries analytics endpoints, excludes bots, prunes retention, and updates URL totalClicks", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/urls",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: { originalUrl: "https://example.com/analytics-target", alias: "metrics" },
    });
    const created = UrlObjectSchema.parse(createRes.json());

    // Seed two human clicks across two days (same visitor) and one bot click.
    const visitorA = "c".repeat(64);
    const humanDay1 = makeClickEvent({
      urlId: created.id,
      shortCode: created.shortCode,
      occurredAt: "2026-12-27T10:00:00.000Z",
      country: "IN",
      referrerHost: "example.com",
      visitorHash: visitorA,
    });
    const humanDay2 = makeClickEvent({
      urlId: created.id,
      shortCode: created.shortCode,
      occurredAt: "2026-12-29T10:00:00.000Z",
      country: "US",
      referrerHost: null,
      visitorHash: visitorA,
    });
    const botClick = makeClickEvent({
      urlId: created.id,
      shortCode: created.shortCode,
      occurredAt: "2026-12-29T11:00:00.000Z",
      userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      visitorHash: null,
    });

    await processClickBatch(
      [
        { id: "1-0", fields: { payload: JSON.stringify(humanDay1) } },
        { id: "2-0", fields: { payload: JSON.stringify(humanDay2) } },
        { id: "3-0", fields: { payload: JSON.stringify(botClick) } },
      ],
      { db: database.db, redis: workerRedis },
    );

    // Summary excludes bot click (2 totalClicks) and counts DISTINCT visitorA once across both days!
    const summaryRes = await app.inject({
      method: "GET",
      url: "/api/v1/analytics/summary?from=2026-12-27&to=2026-12-29",
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    const summary = AnalyticsSummaryResponseSchema.parse(summaryRes.json());
    expect(summary).toEqual({
      totalUrls: 1,
      totalClicks: 2,
      uniqueVisitors: 1,
      uniqueIsEstimate: true,
    });

    // Zero-filled timeseries covers Dec 27, Dec 28 (0), Dec 29.
    const tsRes = await app.inject({
      method: "GET",
      url: `/api/v1/analytics/timeseries?from=2026-12-27&to=2026-12-29&urlId=${created.id}`,
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    expect(AnalyticsTimeseriesResponseSchema.parse(tsRes.json()).points).toEqual([
      { date: "2026-12-27", clicks: 1 },
      { date: "2026-12-28", clicks: 0 },
      { date: "2026-12-29", clicks: 1 },
    ]);

    // Referrer breakdown maps null to "direct".
    const refRes = await app.inject({
      method: "GET",
      url: "/api/v1/analytics/breakdown?dimension=referrer&from=2026-12-27&to=2026-12-29",
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    expect(AnalyticsBreakdownResponseSchema.parse(refRes.json()).items).toEqual([
      { value: "direct", clicks: 1 },
      { value: "example.com", clicks: 1 },
    ]);

    // Top URLs and GET /api/v1/urls reflect non-bot totalClicks = 2.
    const topRes = await app.inject({
      method: "GET",
      url: "/api/v1/analytics/top-urls?from=2026-12-27&to=2026-12-29",
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    const topBody = AnalyticsTopUrlsResponseSchema.parse(topRes.json());
    expect(topBody.items[0]?.clicks).toBe(2);

    const listRes = await app.inject({
      method: "GET",
      url: "/api/v1/urls?sort=totalClicks&order=desc",
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    expect(ListUrlsResponseSchema.parse(listRes.json()).items[0]?.totalClicks).toBe(2);

    // Recent clicks exclude bots (2 items, newest first).
    const recentRes = await app.inject({
      method: "GET",
      url: "/api/v1/analytics/recent?from=2026-12-27&to=2026-12-29",
      headers: { cookie: `urlnest_session=${sessionCookie}` },
    });
    expect(AnalyticsRecentResponseSchema.parse(recentRes.json()).items).toHaveLength(2);

    // Update retention settings to 1 day and run retention cleanup on Dec 29 -> Dec 27 raw/visitors pruned!
    const patchSettings = await app.inject({
      method: "PATCH",
      url: "/api/v1/settings",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${sessionCookie}`,
        "x-csrf-token": csrfToken,
      },
      payload: { rawRetentionDays: 1, visitorRetentionDays: 1 },
    });
    expect(patchSettings.statusCode).toBe(200);
    expect(AppSettingsResponseSchema.parse(patchSettings.json()).rawRetentionDays).toBe(1);

    // Querying older than 1-day visitor retention returns uniqueVisitors: null.
    const oldSummary = AnalyticsSummaryResponseSchema.parse(
      (
        await app.inject({
          method: "GET",
          url: "/api/v1/analytics/summary?from=2026-12-27&to=2026-12-29",
          headers: { cookie: `urlnest_session=${sessionCookie}` },
        })
      ).json(),
    );
    expect(oldSummary.uniqueVisitors).toBeNull();

    const pruned = await runRetentionCleanup(database.db, new Date("2026-12-29T12:00:00.000Z"), 2);
    expect(pruned.deletedClickEvents).toBe(1);
    expect(pruned.deletedDailyVisitors).toBe(1);

    // Permanent daily_analytics rollup survives retention pruning!
    const survivingSummary = AnalyticsSummaryResponseSchema.parse(
      (
        await app.inject({
          method: "GET",
          url: "/api/v1/analytics/summary?from=2026-12-27&to=2026-12-29",
          headers: { cookie: `urlnest_session=${sessionCookie}` },
        })
      ).json(),
    );
    expect(survivingSummary.totalClicks).toBe(2);
  });
});
