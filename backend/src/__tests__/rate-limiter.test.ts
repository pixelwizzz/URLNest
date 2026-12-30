/**
 * Unit tests for the fixed-window IP rate limiter.
 */

import { describe, expect, it } from "vitest";
import { createRateLimiter } from "../modules/auth/index.js";

describe("createRateLimiter", () => {
  it("blocks requests after maxAttempts until the window expires", () => {
    // Use an injected clock to verify window resets deterministically.
    let nowMs = 1_000_000;
    const limiter = createRateLimiter({
      maxAttempts: 5,
      windowMs: 15 * 60 * 1000,
      now: () => nowMs,
    });

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = limiter.consume("login:203.0.113.1");
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(5 - attempt);
    }

    const blocked = limiter.consume("login:203.0.113.1");
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(900);

    // Other keys remain unaffected.
    expect(limiter.consume("login:203.0.113.2").allowed).toBe(true);

    // Advance clock past window expiration.
    nowMs += 15 * 60 * 1000 + 1;
    const afterReset = limiter.consume("login:203.0.113.1");
    expect(afterReset.allowed).toBe(true);
    expect(afterReset.remaining).toBe(4);
  });

  it("bounds memory by evicting oldest entries when maxEntries is reached", () => {
    // Verify capacity bounding does not throw or leak keys beyond maxEntries.
    const limiter = createRateLimiter({
      maxAttempts: 2,
      windowMs: 60_000,
      maxEntries: 2,
      now: () => 10_000,
    });

    expect(limiter.consume("ip-1").allowed).toBe(true);
    expect(limiter.consume("ip-2").allowed).toBe(true);
    expect(limiter.consume("ip-3").allowed).toBe(true);

    // ip-1 was evicted when ip-3 arrived, so ip-1 starts with a fresh counter.
    expect(limiter.consume("ip-1").remaining).toBe(1);
  });
});
