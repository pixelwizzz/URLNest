/**
 * Environment configuration parsing and validation using Zod.
 * Fails fast on invalid or missing variables without exposing secret values.
 */

import { z } from "zod";

/** Converts empty optional environment strings to undefined before validation. */
function emptyToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
}

/** Parses strict string boolean environment flags ("true" | "false"). */
function booleanFlag(defaultValue: boolean) {
  return z.preprocess(
    (value) => (value === undefined || value === "" ? defaultValue : value),
    z.union([z.boolean(), z.enum(["true", "false"]).transform((raw) => raw === "true")]),
  );
}

/** Validates an HTTP/HTTPS public base URL and strips any trailing slash. */
const HttpUrlSchema = z
  .string()
  .url("Must be a valid URL")
  .refine((raw) => {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  }, "Must use http:// or https://")
  .transform((raw) => raw.replace(/\/+$/, ""));

/** Validates a PostgreSQL connection string. */
const PostgresUrlSchema = z
  .string()
  .url("Must be a valid PostgreSQL URL")
  .refine((raw) => {
    const parsed = new URL(raw);
    return parsed.protocol === "postgres:" || parsed.protocol === "postgresql:";
  }, "Must use postgres:// or postgresql://");

/** Validates a Redis connection string. */
const RedisUrlSchema = z
  .string()
  .url("Must be a valid Redis URL")
  .refine((raw) => {
    const parsed = new URL(raw);
    return parsed.protocol === "redis:" || parsed.protocol === "rediss:";
  }, "Must use redis:// or rediss://");

/** Parses TRUST_PROXY as boolean or proxy address/CIDR string. */
const TrustProxySchema = z.preprocess(
  emptyToUndefined,
  z
    .union([z.boolean(), z.string().min(1)])
    .transform((value) => {
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    })
    .optional(),
);

/** Zod schema for all runtime environment variables used by URLNest. */
export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  HOST: z.preprocess(emptyToUndefined, z.string().min(1).default("0.0.0.0")),
  APP_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  PUBLIC_BASE_URL: HttpUrlSchema,
  DATABASE_URL: PostgresUrlSchema,
  REDIS_URL: RedisUrlSchema,
  REDIS_TIMEOUT_MS: z.coerce.number().int().min(5).max(5000).default(50),
  SETUP_TOKEN: z.preprocess(
    emptyToUndefined,
    z.string().min(16, "SETUP_TOKEN must be at least 16 characters when set").optional(),
  ),
  VISITOR_HASH_SECRET: z.string().min(32, "VISITOR_HASH_SECRET must be at least 32 characters"),
  VISITOR_TRACKING: booleanFlag(true),
  COOKIE_SECURE: booleanFlag(true),
  TRUST_PROXY: TrustProxySchema,
  GEOIP_DB_PATH: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  DOCS_PUBLIC: booleanFlag(true),
});

/** Validated runtime configuration derived from EnvSchema. */
export type AppConfig = z.infer<typeof EnvSchema>;

/** Error thrown when environment configuration fails validation. */
export class EnvValidationError extends Error {
  /** Human-readable field validation summary without secret values. */
  public readonly issues: string[];

  /** Creates an environment validation error with sanitized field descriptions. */
  public constructor(issues: string[]) {
    super(
      `Invalid environment configuration:\n${issues.map((issue) => `  - ${issue}`).join("\n")}`,
    );
    this.name = "EnvValidationError";
    this.issues = issues;
  }
}

/**
 * Parses and validates raw environment variables into a typed AppConfig.
 * Throws EnvValidationError with sanitized field messages on failure.
 */
export function parseEnv(rawEnv: Record<string, string | undefined>): AppConfig {
  // Validate against EnvSchema so missing or malformed config stops startup immediately.
  const result = EnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => {
      const field = issue.path.length > 0 ? issue.path.join(".") : "env";
      return `${field}: ${issue.message}`;
    });
    throw new EnvValidationError(issues);
  }

  return result.data;
}
