/**
 * Cryptographic helpers for Argon2id password hashing, constant-time token comparisons,
 * and opaque session/CSRF token generation.
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import argon2 from "argon2";

/** Argon2id work factors matching system-design.md (19 MiB memory, 2 iterations, parallelism 1). */
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

/** Lazily initialized dummy hash used to equalize login timing when no user exists. */
let dummyHashPromise: Promise<string> | undefined;

/** Hashes a plain-text password using Argon2id with configured work factors. */
export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

/** Verifies a plain-text password against a stored Argon2id hash. */
export async function verifyPassword(storedHash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(storedHash, plainPassword);
  } catch {
    return false;
  }
}

/** Runs an Argon2id verification against a dummy hash to prevent user-enumeration timing leaks. */
export async function verifyDummyPassword(plainPassword: string): Promise<void> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword("urlnest-timing-normalization-dummy-value");
  }
  const dummyHash = await dummyHashPromise;
  await verifyPassword(dummyHash, plainPassword);
}

/**
 * Compares two secret strings in constant time via SHA-256 digests so differing
 * string lengths do not reveal prefix or length information.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const digestA = createHash("sha256").update(a, "utf8").digest();
  const digestB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(digestA, digestB);
}

/** Generates a 32-byte cryptographically random opaque session token (base64url). */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Hashes an opaque session token with SHA-256 for storage in `sessions.token_hash`. */
export function hashSessionToken(rawToken: string): Buffer {
  return createHash("sha256").update(rawToken, "utf8").digest();
}

/** Generates a 32-byte cryptographically random CSRF token encoded as hex. */
export function generateCsrfToken(): string {
  return randomBytes(32).toString("hex");
}
