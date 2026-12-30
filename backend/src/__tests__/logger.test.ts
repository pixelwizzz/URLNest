/**
 * Unit tests verifying Pino logger structured output and sensitive field redaction.
 */

import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createLogger } from "../config/logger.js";

describe("createLogger", () => {
  it("redacts secrets, cookies, tokens, and IP fields from structured logs", () => {
    // Capture JSON log output in memory to verify redaction behavior.
    const lines: string[] = [];
    const destination = new Writable({
      write(chunk: Buffer | string, _encoding, callback) {
        lines.push(chunk.toString());
        callback();
      },
    });

    const logger = createLogger({ LOG_LEVEL: "info", NODE_ENV: "production" }, destination);

    logger.info(
      {
        requestId: "req_abc12345",
        payload: {
          password: "super-secret-password",
          token: "raw-session-token",
          ip: "203.0.113.10",
          email: "admin@example.com",
        },
        req: {
          headers: {
            authorization: "Bearer secret",
            cookie: "urlnest_session=secret",
            "x-csrf-token": "csrf-secret",
          },
        },
      },
      "Audit test log",
    );

    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    expect(entry.level).toBe("info");
    expect(entry.message).toBe("Audit test log");
    expect(JSON.stringify(entry)).not.toContain("super-secret-password");
    expect(JSON.stringify(entry)).not.toContain("raw-session-token");
    expect(JSON.stringify(entry)).not.toContain("203.0.113.10");
    expect(JSON.stringify(entry)).not.toContain("Bearer secret");
    expect(JSON.stringify(entry)).not.toContain("urlnest_session=secret");
    expect(JSON.stringify(entry)).not.toContain("csrf-secret");
    expect(JSON.stringify(entry)).toContain("admin@example.com");
  });
});
