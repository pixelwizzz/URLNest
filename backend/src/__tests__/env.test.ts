/**
 * Unit tests for environment configuration validation.
 */

import { describe, expect, it } from "vitest";
import { EnvValidationError, parseEnv } from "../config/env.js";

/** Baseline valid environment variables used across test cases. */
const VALID_ENV: Record<string, string> = {
  PUBLIC_BASE_URL: "https://go.example.com/",
  DATABASE_URL: "postgres://urlnest:devpassword@localhost:5432/urlnest",
  REDIS_URL: "redis://localhost:6379",
  VISITOR_HASH_SECRET: "0123456789abcdef0123456789abcdef",
};

describe("parseEnv", () => {
  it("parses valid configuration and applies documented defaults", () => {
    // Verify defaults, boolean coercion, and trailing-slash trimming on PUBLIC_BASE_URL.
    const config = parseEnv(VALID_ENV);

    expect(config.NODE_ENV).toBe("development");
    expect(config.HOST).toBe("0.0.0.0");
    expect(config.APP_PORT).toBe(3000);
    expect(config.LOG_LEVEL).toBe("info");
    expect(config.PUBLIC_BASE_URL).toBe("https://go.example.com");
    expect(config.REDIS_TIMEOUT_MS).toBe(50);
    expect(config.VISITOR_TRACKING).toBe(true);
    expect(config.COOKIE_SECURE).toBe(true);
    expect(config.DOCS_PUBLIC).toBe(true);
    expect(config.SETUP_TOKEN).toBeUndefined();
    expect(config.TRUST_PROXY).toBeUndefined();
    expect(config.GEOIP_DB_PATH).toBeUndefined();
  });

  it("parses explicit optional flags and proxy settings", () => {
    // Check string boolean conversion and optional secret/path values.
    const config = parseEnv({
      ...VALID_ENV,
      NODE_ENV: "production",
      APP_PORT: "8080",
      LOG_LEVEL: "warn",
      REDIS_TIMEOUT_MS: "75",
      VISITOR_TRACKING: "false",
      COOKIE_SECURE: "false",
      DOCS_PUBLIC: "false",
      TRUST_PROXY: "127.0.0.1",
      SETUP_TOKEN: "setup_token_at_least_16_chars",
      GEOIP_DB_PATH: "/data/GeoLite2-Country.mmdb",
    });

    expect(config.NODE_ENV).toBe("production");
    expect(config.APP_PORT).toBe(8080);
    expect(config.LOG_LEVEL).toBe("warn");
    expect(config.REDIS_TIMEOUT_MS).toBe(75);
    expect(config.VISITOR_TRACKING).toBe(false);
    expect(config.COOKIE_SECURE).toBe(false);
    expect(config.DOCS_PUBLIC).toBe(false);
    expect(config.TRUST_PROXY).toBe("127.0.0.1");
    expect(config.SETUP_TOKEN).toBe("setup_token_at_least_16_chars");
    expect(config.GEOIP_DB_PATH).toBe("/data/GeoLite2-Country.mmdb");
  });

  it("rejects unsupported URL protocols and short secrets without leaking values", () => {
    // Ensure invalid protocols and short VISITOR_HASH_SECRET produce EnvValidationError.
    let caught: unknown;
    try {
      parseEnv({
        PUBLIC_BASE_URL: "ftp://go.example.com",
        DATABASE_URL: "mysql://user:secretpass@localhost:3306/db",
        REDIS_URL: "http://localhost:6379",
        VISITOR_HASH_SECRET: "too-short-secret",
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(EnvValidationError);
    const validationError = caught as EnvValidationError;
    expect(validationError.issues.length).toBeGreaterThanOrEqual(4);
    expect(validationError.message).not.toContain("too-short-secret");
    expect(validationError.message).not.toContain("secretpass");
  });
});
