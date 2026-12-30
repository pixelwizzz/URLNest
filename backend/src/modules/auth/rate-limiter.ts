/**
 * Bounded in-memory fixed-window rate limiter used to throttle login and setup attempts per IP.
 */

/** Configuration options for creating a RateLimiter instance. */
export interface RateLimiterOptions {
  readonly maxAttempts: number;
  readonly windowMs: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
}

/** Result returned when checking and recording a rate-limited attempt. */
export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

/** Internal counter state tracked per key. */
interface RateLimitBucket {
  count: number;
  resetAtMs: number;
}

/** Interface exposed by the rate limiter service. */
export interface RateLimiter {
  /** Records an attempt for the given key and returns whether it is permitted. */
  consume(key: string): RateLimitResult;
  /** Clears all tracked rate-limit buckets (intended for testing). */
  reset(): void;
}

/** Default upper bound on tracked keys to prevent unbounded memory growth. */
const DEFAULT_MAX_ENTRIES = 10_000;

/** Creates a bounded in-memory rate limiter with an injectable clock. */
export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const {
    maxAttempts,
    windowMs,
    maxEntries = DEFAULT_MAX_ENTRIES,
    now = () => Date.now(),
  } = options;
  const buckets = new Map<string, RateLimitBucket>();

  /** Removes expired buckets first, then oldest entries if still over capacity. */
  function evictIfNeeded(currentMs: number): void {
    if (buckets.size < maxEntries) return;

    for (const [entryKey, bucket] of buckets) {
      if (bucket.resetAtMs <= currentMs) {
        buckets.delete(entryKey);
      }
    }

    while (buckets.size >= maxEntries) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

  return {
    consume(key: string): RateLimitResult {
      const currentMs = now();
      const existing = buckets.get(key);

      // Start a fresh window when no active bucket exists or the prior window has elapsed.
      if (!existing || existing.resetAtMs <= currentMs) {
        evictIfNeeded(currentMs);
        const resetAtMs = currentMs + windowMs;
        buckets.set(key, { count: 1, resetAtMs });
        return {
          allowed: true,
          remaining: Math.max(0, maxAttempts - 1),
          retryAfterSeconds: Math.ceil(windowMs / 1000),
        };
      }

      // Count the attempt before verification so crashes cannot bypass the limit.
      existing.count += 1;
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - currentMs) / 1000));

      if (existing.count > maxAttempts) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds,
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, maxAttempts - existing.count),
        retryAfterSeconds,
      };
    },

    reset(): void {
      buckets.clear();
    },
  };
}
