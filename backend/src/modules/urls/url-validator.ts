/**
 * URL validation, normalization, reserved-code checks, and lifecycle status helpers.
 */

import {
  ORIGINAL_URL_MAX_LENGTH,
  RESERVED_SHORT_CODE_SET,
  SHORT_CODE_PATTERN,
  ValidationError,
  type UrlStatus,
} from "@urlnest/shared";
import type { UrlRow } from "../../database/schema.js";

/** Checks whether a short code matches a reserved application route segment. */
export function isReservedShortCode(code: string): boolean {
  return RESERVED_SHORT_CODE_SET.has(code.toLowerCase());
}

/** Checks whether a candidate redirect code has valid format and is not reserved. */
export function isValidRedirectCode(code: string): boolean {
  return SHORT_CODE_PATTERN.test(code) && !isReservedShortCode(code);
}

/**
 * Validates and normalizes a destination URL using the WHATWG URL parser.
 * Rejects non-HTTP(S) protocols, embedded credentials, oversized URLs, and self-loops.
 */
export function validateAndNormalizeOriginalUrl(rawUrl: string, publicBaseUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || trimmed.length > ORIGINAL_URL_MAX_LENGTH) {
    throw new ValidationError(`URL must be between 1 and ${ORIGINAL_URL_MAX_LENGTH} characters.`, [
      { field: "originalUrl", issue: "invalid_length" },
    ]);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ValidationError("Enter a valid URL.", [
      { field: "originalUrl", issue: "invalid_url" },
    ]);
  }

  // Restrict to HTTP and HTTPS to prevent javascript:, data:, or file: schemes.
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ValidationError("Enter a URL that starts with http:// or https://.", [
      { field: "originalUrl", issue: "unsupported_protocol" },
    ]);
  }

  // Reject embedded username/password credentials inside URLs.
  if (parsed.username !== "" || parsed.password !== "") {
    throw new ValidationError("Destination URLs cannot contain embedded credentials.", [
      { field: "originalUrl", issue: "embedded_credentials" },
    ]);
  }

  // Prevent redirect loops pointing back to the URLNest public host.
  const publicHost = new URL(publicBaseUrl).host.toLowerCase();
  if (parsed.host.toLowerCase() === publicHost) {
    throw new ValidationError("Destination URL cannot point to this URLNest host.", [
      { field: "originalUrl", issue: "redirect_loop" },
    ]);
  }

  const normalized = parsed.toString();
  if (normalized.length > ORIGINAL_URL_MAX_LENGTH) {
    throw new ValidationError(`Normalized URL exceeds ${ORIGINAL_URL_MAX_LENGTH} characters.`, [
      { field: "originalUrl", issue: "invalid_length" },
    ]);
  }

  return normalized;
}

/** Validates an optional ISO expiration timestamp, ensuring non-null values lie in the future. */
export function parseFutureExpiry(
  expiresAt: string | null | undefined,
  nowMs: number,
): Date | null | undefined {
  if (expiresAt === undefined) return undefined;
  if (expiresAt === null) return null;

  const parsed = new Date(expiresAt);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= nowMs) {
    throw new ValidationError("Expiration time must be in the future.", [
      { field: "expiresAt", issue: "must_be_in_future" },
    ]);
  }

  return parsed;
}

/** Computes the lifecycle status (`active`, `inactive`, or `expired`) at `nowMs`. */
export function computeUrlStatus(
  row: Pick<UrlRow, "isActive" | "expiresAt" | "deletedAt">,
  nowMs: number,
): UrlStatus {
  if (row.deletedAt !== null || !row.isActive) {
    return "inactive";
  }
  if (row.expiresAt !== null && row.expiresAt.getTime() <= nowMs) {
    return "expired";
  }
  return "active";
}
