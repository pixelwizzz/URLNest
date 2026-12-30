/**
 * Unit tests for URL validation, normalization, reserved codes, and lifecycle status.
 */

import { describe, expect, it } from "vitest";
import { AliasSchema, RESERVED_SHORT_CODES, ValidationError } from "@urlnest/shared";
import {
  computeUrlStatus,
  isReservedShortCode,
  isValidRedirectCode,
  parseFutureExpiry,
  validateAndNormalizeOriginalUrl,
} from "../modules/urls/index.js";

/** Public base URL used for self-referential loop validation tests. */
const PUBLIC_BASE_URL = "https://go.example.com";

describe("URL validation and normalization", () => {
  it("accepts and normalizes http and https URLs", () => {
    expect(validateAndNormalizeOriginalUrl("https://Example.COM/path?a=1", PUBLIC_BASE_URL)).toBe(
      "https://example.com/path?a=1",
    );
    expect(validateAndNormalizeOriginalUrl("http://example.org", PUBLIC_BASE_URL)).toBe(
      "http://example.org/",
    );
  });

  it("rejects unsupported protocols, credentials, oversized URLs, and self-loops", () => {
    expect(() => validateAndNormalizeOriginalUrl("javascript:alert(1)", PUBLIC_BASE_URL)).toThrow(
      ValidationError,
    );

    expect(() =>
      validateAndNormalizeOriginalUrl("https://user:pass@example.com/secret", PUBLIC_BASE_URL),
    ).toThrow(ValidationError);

    expect(() =>
      validateAndNormalizeOriginalUrl("https://go.example.com/Q0u", PUBLIC_BASE_URL),
    ).toThrow(ValidationError);

    const oversized = `https://example.com/${"a".repeat(2040)}`;
    expect(() => validateAndNormalizeOriginalUrl(oversized, PUBLIC_BASE_URL)).toThrow(
      ValidationError,
    );
  });

  it("rejects reserved route names and malformed aliases", () => {
    for (const reserved of RESERVED_SHORT_CODES) {
      expect(isReservedShortCode(reserved)).toBe(true);
      expect(isReservedShortCode(reserved.toUpperCase())).toBe(true);
      expect(isValidRedirectCode(reserved)).toBe(false);
      expect(AliasSchema.safeParse(reserved).success).toBe(false);
    }

    expect(AliasSchema.safeParse("ab").success).toBe(false);
    expect(AliasSchema.safeParse("bad alias!").success).toBe(false);
    expect(AliasSchema.safeParse("launch-2026_v1").success).toBe(true);
  });

  it("computes URL lifecycle status and validates future expiry using an injected clock", () => {
    const nowMs = 1_750_000_000_000;

    expect(() => parseFutureExpiry(new Date(nowMs - 1000).toISOString(), nowMs)).toThrow(
      ValidationError,
    );
    expect(parseFutureExpiry(null, nowMs)).toBeNull();
    expect(parseFutureExpiry(new Date(nowMs + 60_000).toISOString(), nowMs)).toBeInstanceOf(Date);

    expect(computeUrlStatus({ isActive: true, expiresAt: null, deletedAt: null }, nowMs)).toBe(
      "active",
    );
    expect(computeUrlStatus({ isActive: false, expiresAt: null, deletedAt: null }, nowMs)).toBe(
      "inactive",
    );
    expect(
      computeUrlStatus({ isActive: true, expiresAt: new Date(nowMs - 1), deletedAt: null }, nowMs),
    ).toBe("expired");
    expect(
      computeUrlStatus({ isActive: true, expiresAt: null, deletedAt: new Date(nowMs - 1) }, nowMs),
    ).toBe("inactive");
  });
});
