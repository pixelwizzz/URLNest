/**
 * Integration tests for PostgreSQL migrations, single-admin setup, authentication,
 * sessions, CSRF/Origin validation, and rate limiting against real PostgreSQL via Testcontainers.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import type { FastifyInstance } from "fastify";
import {
  ApiErrorBodySchema,
  AuthSessionResponseSchema,
  SetupResponseSchema,
  SetupStatusResponseSchema,
} from "@urlnest/shared";
import { buildApp } from "../app.js";
import { createDatabaseClient, type DatabaseClient } from "../database/client.js";
import { runMigrations } from "../database/migrate.js";
import { sessions, users } from "../database/schema.js";
import {
  createAuthRepository,
  createAuthService,
  createRateLimiter,
  type RateLimiter,
} from "../modules/auth/index.js";

/** Public base URL simulated for Origin checks during HTTP integration tests. */
const TEST_PUBLIC_BASE_URL = "https://urlnest.test";

/** One-time setup token configured for the test application instance. */
const TEST_SETUP_TOKEN = "integration_setup_token_12345";

/** Shared container and app handles across integration tests in this suite. */
let container: StartedPostgreSqlContainer;
let database: DatabaseClient;
let rateLimiter: RateLimiter;
let app: FastifyInstance;
let currentClockMs = 1_750_000_000_000;

/** Extracts the raw `urlnest_session` cookie value from Fastify `set-cookie` headers. */
function extractSessionCookie(setCookieHeader: string | string[] | undefined): string {
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const match = cookies
    .map((entry) => /^urlnest_session=([^;]+)/.exec(entry))
    .find((found) => found !== null);
  if (!match?.[1]) {
    throw new Error("Expected urlnest_session Set-Cookie header");
  }
  return match[1];
}

beforeAll(async () => {
  // Start a real PostgreSQL 17 Alpine container and run forward-only Drizzle migrations.
  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  database = createDatabaseClient(container.getConnectionUri());

  await runMigrations(database.pool);
  // Running migrations a second time under advisory lock must be a safe no-op.
  await runMigrations(database.pool);

  rateLimiter = createRateLimiter({
    maxAttempts: 5,
    windowMs: 15 * 60 * 1000,
    now: () => currentClockMs,
  });

  const authService = createAuthService({
    repository: createAuthRepository(database.db),
    setupToken: TEST_SETUP_TOKEN,
    now: () => currentClockMs,
  });

  app = buildApp({
    config: {
      LOG_LEVEL: "silent",
      NODE_ENV: "test",
      TRUST_PROXY: undefined,
    },
    healthProbes: {
      checkDatabase: () => database.ping(),
      checkRedis: () => Promise.resolve({ status: "ok" }),
      checkWorker: () => Promise.resolve({ status: "ok" }),
    },
    auth: {
      authService,
      rateLimiter,
      publicBaseUrl: TEST_PUBLIC_BASE_URL,
      cookieSecure: true,
    },
  });
}, 60_000);

beforeEach(async () => {
  // Reset database state, rate limits, and injected clock before each scenario.
  currentClockMs = 1_750_000_000_000;
  rateLimiter.reset();
  await database.db.delete(sessions);
  await database.db.delete(users);
});

afterAll(async () => {
  if (app) await app.close();
  if (database) await database.close();
  if (container) await container.stop();
});

describe("initial setup integration", () => {
  it("rejects wrong setup tokens and bad Origin headers", async () => {
    const statusBefore = await app.inject({ method: "GET", url: "/api/v1/setup" });
    expect(statusBefore.statusCode).toBe(200);
    expect(SetupStatusResponseSchema.parse(statusBefore.json()).isSetUp).toBe(false);

    // Wrong Origin must be rejected with 403 CSRF_INVALID.
    const badOrigin = await app.inject({
      method: "POST",
      url: "/api/v1/setup",
      headers: { origin: "https://evil.example" },
      payload: {
        setupToken: TEST_SETUP_TOKEN,
        email: "admin@example.com",
        password: "StrongPassword!123",
      },
    });
    expect(badOrigin.statusCode).toBe(403);
    expect(ApiErrorBodySchema.parse(badOrigin.json()).error.code).toBe("CSRF_INVALID");

    // Wrong setup token must be rejected with 403 SETUP_TOKEN_INVALID.
    const badToken = await app.inject({
      method: "POST",
      url: "/api/v1/setup",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: {
        setupToken: "wrong-setup-token-value",
        email: "admin@example.com",
        password: "StrongPassword!123",
      },
    });
    expect(badToken.statusCode).toBe(403);
    expect(ApiErrorBodySchema.parse(badToken.json()).error.code).toBe("SETUP_TOKEN_INVALID");
  });

  it("allows only one administrator even under concurrent setup requests", async () => {
    const requestPayload = {
      method: "POST" as const,
      url: "/api/v1/setup",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: {
        setupToken: TEST_SETUP_TOKEN,
        email: "Admin@Example.com",
        password: "StrongPassword!123",
      },
    };

    const [first, second] = await Promise.all([
      app.inject(requestPayload),
      app.inject(requestPayload),
    ]);

    const statuses = [first.statusCode, second.statusCode].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const winner = first.statusCode === 201 ? first : second;
    const loser = first.statusCode === 409 ? first : second;

    expect(SetupResponseSchema.parse(winner.json()).user.email).toBe("admin@example.com");
    expect(ApiErrorBodySchema.parse(loser.json()).error.code).toBe("ALREADY_SET_UP");

    const statusAfter = await app.inject({ method: "GET", url: "/api/v1/setup" });
    expect(SetupStatusResponseSchema.parse(statusAfter.json()).isSetUp).toBe(true);
  });
});

describe("authentication, sessions, CSRF, and rate limiting integration", () => {
  /** Seeds the singleton administrator before running auth scenarios. */
  async function createAdmin(): Promise<void> {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/setup",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: {
        setupToken: TEST_SETUP_TOKEN,
        email: "admin@example.com",
        password: "InitialPassword!123",
      },
    });
    expect(response.statusCode).toBe(201);
  }

  it("rejects anonymous access on all protected endpoints", async () => {
    const me = await app.inject({ method: "GET", url: "/api/v1/auth/me" });
    const logout = await app.inject({
      method: "POST",
      url: "/api/v1/auth/logout",
      headers: { origin: TEST_PUBLIC_BASE_URL },
    });
    const password = await app.inject({
      method: "PUT",
      url: "/api/v1/auth/password",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: {
        currentPassword: "InitialPassword!123",
        newPassword: "UpdatedPassword!123",
      },
    });

    expect(me.statusCode).toBe(401);
    expect(logout.statusCode).toBe(401);
    expect(password.statusCode).toBe(401);
  });

  it("rate limits failed login attempts and sets Retry-After", async () => {
    await createAdmin();

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const failed = await app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        headers: { origin: TEST_PUBLIC_BASE_URL },
        payload: {
          email: "admin@example.com",
          password: "wrong-password-123",
        },
      });
      expect(failed.statusCode).toBe(401);
      expect(ApiErrorBodySchema.parse(failed.json()).error.code).toBe("INVALID_CREDENTIALS");
    }

    const rateLimited = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: {
        email: "admin@example.com",
        password: "InitialPassword!123",
      },
    });

    expect(rateLimited.statusCode).toBe(429);
    expect(rateLimited.headers["retry-after"]).toBe("900");
    expect(ApiErrorBodySchema.parse(rateLimited.json()).error.code).toBe("RATE_LIMITED");
  });

  it("supports login, session inspection, CSRF enforcement, and logout", async () => {
    await createAdmin();

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: {
        email: "admin@example.com",
        password: "InitialPassword!123",
      },
    });
    expect(loginRes.statusCode).toBe(200);
    const sessionBody = AuthSessionResponseSchema.parse(loginRes.json());
    const cookieToken = extractSessionCookie(loginRes.headers["set-cookie"]);

    // Verify cookie flags include HttpOnly, SameSite=Lax, and Secure.
    const rawCookieHeader = String(loginRes.headers["set-cookie"]);
    expect(rawCookieHeader).toContain("HttpOnly");
    expect(rawCookieHeader).toContain("SameSite=Lax");
    expect(rawCookieHeader).toContain("Secure");

    // GET /auth/me succeeds with valid session cookie.
    const meRes = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: `urlnest_session=${cookieToken}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(AuthSessionResponseSchema.parse(meRes.json()).user.email).toBe("admin@example.com");

    // POST /auth/logout without CSRF token fails with 403.
    const logoutNoCsrf = await app.inject({
      method: "POST",
      url: "/api/v1/auth/logout",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${cookieToken}`,
      },
    });
    expect(logoutNoCsrf.statusCode).toBe(403);
    expect(ApiErrorBodySchema.parse(logoutNoCsrf.json()).error.code).toBe("CSRF_INVALID");

    // POST /auth/logout with valid CSRF token succeeds and invalidates the session.
    const logoutOk = await app.inject({
      method: "POST",
      url: "/api/v1/auth/logout",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${cookieToken}`,
        "x-csrf-token": sessionBody.csrfToken,
      },
    });
    expect(logoutOk.statusCode).toBe(204);

    const meAfterLogout = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: `urlnest_session=${cookieToken}` },
    });
    expect(meAfterLogout.statusCode).toBe(401);
  });

  it("revokes all active sessions when the administrator changes password", async () => {
    await createAdmin();

    // Open two concurrent administrator sessions.
    const loginOne = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: { email: "admin@example.com", password: "InitialPassword!123" },
    });
    const loginTwo = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: { email: "admin@example.com", password: "InitialPassword!123" },
    });

    const bodyOne = AuthSessionResponseSchema.parse(loginOne.json());
    const cookieOne = extractSessionCookie(loginOne.headers["set-cookie"]);
    const cookieTwo = extractSessionCookie(loginTwo.headers["set-cookie"]);

    // Wrong current password returns 401 and leaves sessions intact.
    const badCurrent = await app.inject({
      method: "PUT",
      url: "/api/v1/auth/password",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${cookieOne}`,
        "x-csrf-token": bodyOne.csrfToken,
      },
      payload: {
        currentPassword: "WrongCurrentPassword!",
        newPassword: "UpdatedPassword!123",
      },
    });
    expect(badCurrent.statusCode).toBe(401);

    // Valid password change returns 204 and revokes both session 1 and session 2.
    const changed = await app.inject({
      method: "PUT",
      url: "/api/v1/auth/password",
      headers: {
        origin: TEST_PUBLIC_BASE_URL,
        cookie: `urlnest_session=${cookieOne}`,
        "x-csrf-token": bodyOne.csrfToken,
      },
      payload: {
        currentPassword: "InitialPassword!123",
        newPassword: "UpdatedPassword!123",
      },
    });
    expect(changed.statusCode).toBe(204);

    const meOne = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: `urlnest_session=${cookieOne}` },
    });
    const meTwo = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: `urlnest_session=${cookieTwo}` },
    });
    expect(meOne.statusCode).toBe(401);
    expect(meTwo.statusCode).toBe(401);

    // Old password fails; new password succeeds.
    const oldLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: { email: "admin@example.com", password: "InitialPassword!123" },
    });
    expect(oldLogin.statusCode).toBe(401);

    const newLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { origin: TEST_PUBLIC_BASE_URL },
      payload: { email: "admin@example.com", password: "UpdatedPassword!123" },
    });
    expect(newLogin.statusCode).toBe(200);
  });
});
