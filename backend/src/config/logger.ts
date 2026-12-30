/**
 * Structured Pino logger configuration with strict secret, cookie, and IP redaction.
 */

import pino, { type Logger, type LoggerOptions } from "pino";
import type { AppConfig } from "./env.js";

/** Log paths redacted across all structured log entries to protect secrets and PII. */
export const REDACT_PATHS: string[] = [
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["x-csrf-token"]',
  'req.headers["x-forwarded-for"]',
  'res.headers["set-cookie"]',
  "*.password",
  "*.currentPassword",
  "*.newPassword",
  "*.passwordHash",
  "*.setupToken",
  "*.csrfToken",
  "*.token",
  "*.tokenHash",
  "*.visitorHash",
  "*.secret",
  "*.cookie",
  "*.ip",
  "*.remoteAddress",
];

/** Builds Pino logger options suitable for both standalone use and Fastify integration. */
export function createLoggerOptions(
  config: Pick<AppConfig, "LOG_LEVEL" | "NODE_ENV">,
): LoggerOptions {
  // Emit structured JSON logs with ISO timestamps and strict redaction.
  return {
    level: config.NODE_ENV === "test" && config.LOG_LEVEL === "info" ? "silent" : config.LOG_LEVEL,
    messageKey: "message",
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level(label) {
        return { level: label };
      },
    },
    redact: {
      paths: REDACT_PATHS,
      censor: "[REDACTED]",
    },
  };
}

/** Creates a standalone Pino logger instance configured with URLNest redaction rules. */
export function createLogger(
  config: Pick<AppConfig, "LOG_LEVEL" | "NODE_ENV">,
  destination?: pino.DestinationStream,
): Logger {
  const options = createLoggerOptions(config);
  return destination ? pino(options, destination) : pino(options);
}
