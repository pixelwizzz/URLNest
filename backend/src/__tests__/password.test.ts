/**
 * Unit tests for Argon2id password hashing and constant-time token utilities.
 */

import { describe, expect, it } from "vitest";
import {
  generateCsrfToken,
  generateSessionToken,
  hashSessionToken,
} from "../modules/auth/password.js";
import { hashPassword, timingSafeEqualStrings, verifyPassword } from "../modules/auth/index.js";

describe("password and token cryptography", () => {
  it("hashes and verifies passwords using Argon2id with expected work factors", async () => {
    // Verify Argon2id encoding parameters and matching vs non-matching passwords.
    const hash = await hashPassword("correct-horse-battery-staple");

    expect(hash).toContain("$argon2id$");
    expect(hash).toContain("m=19456,t=2,p=1");
    await expect(verifyPassword(hash, "correct-horse-battery-staple")).resolves.toBe(true);
    await expect(verifyPassword(hash, "wrong-password-attempt")).resolves.toBe(false);
    await expect(verifyPassword("not-a-valid-hash", "anything")).resolves.toBe(false);
  });

  it("compares strings in constant time regardless of differing lengths", () => {
    // Verify timingSafeEqualStrings handles matching, differing, and uneven lengths.
    expect(timingSafeEqualStrings("secret-token-value", "secret-token-value")).toBe(true);
    expect(timingSafeEqualStrings("secret-token-value", "secret-token-other")).toBe(false);
    expect(timingSafeEqualStrings("short", "much-longer-secret")).toBe(false);
  });

  it("generates opaque session tokens, 32-byte SHA-256 hashes, and CSRF tokens", () => {
    // Confirm generated tokens are distinct and hashes are 32 bytes.
    const tokenA = generateSessionToken();
    const tokenB = generateSessionToken();
    const hashA = hashSessionToken(tokenA);
    const csrf = generateCsrfToken();

    expect(tokenA).not.toBe(tokenB);
    expect(hashA).toHaveLength(32);
    expect(csrf).toHaveLength(64);
  });
});
