/**
 * Unit tests for shared error classes and health contract schemas.
 */

import { describe, expect, it } from "vitest";
import {
  ApiErrorBodySchema,
  AppError,
  DependencyUnavailableError,
  LiveHealthResponseSchema,
  NotFoundError,
  ReadyHealthResponseSchema,
  ValidationError,
} from "../index.js";

describe("shared error hierarchy", () => {
  it("constructs ValidationError with HTTP 400 and details", () => {
    // Verify validation errors preserve code, status, and field details.
    const error = new ValidationError("Invalid URL", [
      { field: "originalUrl", issue: "unsupported_protocol" },
    ]);

    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.statusCode).toBe(400);
    expect(error.details).toEqual([{ field: "originalUrl", issue: "unsupported_protocol" }]);
  });

  it("constructs NotFoundError and DependencyUnavailableError with expected status codes", () => {
    // Check default status mappings for standard error subclasses.
    const notFound = new NotFoundError();
    const unavailable = new DependencyUnavailableError("DB down", new Error("ECONNREFUSED"));

    expect(notFound.statusCode).toBe(404);
    expect(notFound.code).toBe("NOT_FOUND");
    expect(unavailable.statusCode).toBe(503);
    expect(unavailable.code).toBe("DEPENDENCY_UNAVAILABLE");
  });

  it("validates API error envelope schema", () => {
    // Ensure a conforming error envelope parses without errors.
    const parsed = ApiErrorBodySchema.parse({
      error: {
        code: "VALIDATION_FAILED",
        message: "Enter a valid URL.",
        details: [{ field: "originalUrl", issue: "invalid_url" }],
        requestId: "req_123",
      },
    });

    expect(parsed.error.code).toBe("VALIDATION_FAILED");
  });
});

describe("shared health schemas", () => {
  it("validates live and ready health payloads", () => {
    // Parse both live and ready schemas using ISO UTC timestamps.
    const live = LiveHealthResponseSchema.parse({
      status: "ok",
      timestamp: "2026-12-29T10:30:00.000Z",
    });
    const ready = ReadyHealthResponseSchema.parse({
      status: "degraded",
      timestamp: "2026-12-29T10:30:00.000Z",
      checks: {
        database: { status: "ok", latencyMs: 2 },
        redis: { status: "down", detail: "connection refused" },
        worker: { status: "degraded", detail: "redis unavailable" },
      },
    });

    expect(live.status).toBe("ok");
    expect(ready.checks.redis.status).toBe("down");
  });
});
