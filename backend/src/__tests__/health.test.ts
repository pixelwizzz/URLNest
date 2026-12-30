/**
 * HTTP tests for health endpoints, request ID propagation, and centralized error handling.
 */

import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  ApiErrorBodySchema,
  LiveHealthResponseSchema,
  ReadyHealthResponseSchema,
  ValidationError,
} from "@urlnest/shared";
import { buildApp } from "../app.js";
import type { HealthProbes } from "../api/controllers/health-controller.js";

/** Tracks Fastify instances opened during tests for reliable cleanup. */
const openApps: FastifyInstance[] = [];

/** Helper constructing a test Fastify app with injectable health probes. */
function createTestApp(probes: HealthProbes): FastifyInstance {
  const app = buildApp({
    config: {
      LOG_LEVEL: "silent",
      NODE_ENV: "test",
      TRUST_PROXY: undefined,
    },
    healthProbes: probes,
  });
  openApps.push(app);
  return app;
}

afterEach(async () => {
  while (openApps.length > 0) {
    const app = openApps.pop();
    if (app) await app.close();
  }
});

describe("health endpoints", () => {
  it("returns 200 OK for GET /health/live with request ID header", async () => {
    // Live endpoint should respond without touching database or Redis probes.
    const app = createTestApp({
      checkDatabase: () => Promise.resolve({ status: "down" }),
      checkRedis: () => Promise.resolve({ status: "down" }),
      checkWorker: () => Promise.resolve({ status: "down" }),
    });

    const response = await app.inject({
      method: "GET",
      url: "/health/live",
      headers: { "x-request-id": "req_custom_1234" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["x-request-id"]).toBe("req_custom_1234");
    const parsed = LiveHealthResponseSchema.parse(response.json());
    expect(parsed.status).toBe("ok");
  });

  it("returns 200 ok when database, redis, and worker are healthy", async () => {
    // All healthy dependencies yield status "ok".
    const app = createTestApp({
      checkDatabase: () => Promise.resolve({ status: "ok", latencyMs: 1.2 }),
      checkRedis: () => Promise.resolve({ status: "ok", latencyMs: 0.4 }),
      checkWorker: () => Promise.resolve({ status: "ok", latencyMs: 0.5 }),
    });

    const response = await app.inject({ method: "GET", url: "/health/ready" });

    expect(response.statusCode).toBe(200);
    const parsed = ReadyHealthResponseSchema.parse(response.json());
    expect(parsed.status).toBe("ok");
    expect(parsed.checks.database.status).toBe("ok");
    expect(parsed.checks.redis.status).toBe("ok");
    expect(parsed.checks.worker.status).toBe("ok");
  });

  it("returns 200 degraded when PostgreSQL is up but Redis or worker is down", async () => {
    // Redirects still work when Redis/worker is down, so readiness remains 200 degraded.
    const app = createTestApp({
      checkDatabase: () => Promise.resolve({ status: "ok", latencyMs: 2.1 }),
      checkRedis: () => Promise.resolve({ status: "down", detail: "connection refused" }),
      checkWorker: () => Promise.resolve({ status: "degraded", detail: "redis unavailable" }),
    });

    const response = await app.inject({ method: "GET", url: "/health/ready" });

    expect(response.statusCode).toBe(200);
    const parsed = ReadyHealthResponseSchema.parse(response.json());
    expect(parsed.status).toBe("degraded");
    expect(parsed.checks.redis.status).toBe("down");
  });

  it("returns 503 unavailable when PostgreSQL is down", async () => {
    // Database outage renders the service unavailable (503).
    const app = createTestApp({
      checkDatabase: () => Promise.resolve({ status: "down", detail: "ECONNREFUSED" }),
      checkRedis: () => Promise.resolve({ status: "ok", latencyMs: 0.5 }),
      checkWorker: () => Promise.resolve({ status: "ok", latencyMs: 0.5 }),
    });

    const response = await app.inject({ method: "GET", url: "/health/ready" });

    expect(response.statusCode).toBe(503);
    const parsed = ReadyHealthResponseSchema.parse(response.json());
    expect(parsed.status).toBe("unavailable");
  });
});

describe("centralized error handler", () => {
  it("maps AppError instances into the canonical error envelope", async () => {
    // Register a test-only route throwing ValidationError to verify error serialization.
    const app = createTestApp({
      checkDatabase: () => Promise.resolve({ status: "ok" }),
      checkRedis: () => Promise.resolve({ status: "ok" }),
      checkWorker: () => Promise.resolve({ status: "ok" }),
    });

    app.get("/test-error", () => {
      throw new ValidationError("Bad URL", [{ field: "originalUrl", issue: "invalid_url" }]);
    });

    const response = await app.inject({ method: "GET", url: "/test-error" });

    expect(response.statusCode).toBe(400);
    const body = ApiErrorBodySchema.parse(response.json());
    expect(body.error.code).toBe("VALIDATION_FAILED");
    expect(body.error.details).toEqual([{ field: "originalUrl", issue: "invalid_url" }]);
    expect(body.error.requestId).toMatch(/^req_/);
  });
});
