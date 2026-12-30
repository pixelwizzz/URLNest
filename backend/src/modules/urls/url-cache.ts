/**
 * Redis cache-aside operations and race-safe invalidation markers for short links.
 */

import { UrlCacheEntrySchema, type UrlCacheEntry } from "@urlnest/shared";
import type { RedisClient } from "../../cache/redis-client.js";

/** Prefix applied to all cached short link entries in Redis. */
const URL_CACHE_KEY_PREFIX = "urlnest:url:";

/** Default cache lifetime (1 hour) for active/inactive link entries. */
export const URL_CACHE_TTL_SECONDS = 3600;

/** Negative cache lifetime (60 seconds) for unknown short codes. */
export const URL_MISSING_TTL_SECONDS = 60;

/** Short-lived invalidation marker lifetime (5 seconds) to block stale fills. */
export const URL_INVALIDATED_TTL_SECONDS = 5;

/** Cache lookup outcome distinguishing misses from Redis outages. */
export interface CacheReadResult {
  readonly entry: UrlCacheEntry | null;
  readonly redisAvailable: boolean;
}

/** Cache service wrapping `urlnest:url:{code}` operations. */
export interface UrlCache {
  /** Reads and validates a cached short-code entry; swallows Redis errors for resilience. */
  get(shortCode: string): Promise<CacheReadResult>;
  /** Fills a link entry using `SET NX` so concurrent edits/invalidations win. */
  fillLinkNx(
    shortCode: string,
    entry: Extract<UrlCacheEntry, { state: "active" | "inactive" }>,
    expiresAt: Date | null,
    nowMs: number,
  ): Promise<void>;
  /** Fills a negative cache entry (`missing`) using `SET NX`. */
  fillMissingNx(shortCode: string): Promise<void>;
  /** Writes a 5-second `invalidated` marker after a DB commit, retrying once on failure. */
  invalidate(shortCode: string): Promise<boolean>;
  /** Clears any cached `missing` entry when a new short code is created. */
  clearMissing(shortCode: string): Promise<void>;
}

/** Builds the Redis key for a short code. */
export function buildUrlCacheKey(shortCode: string): string {
  return `${URL_CACHE_KEY_PREFIX}${shortCode}`;
}

/** Creates a UrlCache backed by a fail-fast RedisClient. */
export function createUrlCache(redis: RedisClient): UrlCache {
  return {
    async get(shortCode: string): Promise<CacheReadResult> {
      try {
        const raw = await redis.get(buildUrlCacheKey(shortCode));
        if (raw === null) {
          return { entry: null, redisAvailable: true };
        }

        const parsedJson: unknown = JSON.parse(raw);
        const validated = UrlCacheEntrySchema.safeParse(parsedJson);
        if (!validated.success) {
          return { entry: null, redisAvailable: true };
        }

        return { entry: validated.data, redisAvailable: true };
      } catch {
        // Treat Redis errors or timeouts as unavailable so redirects fall back to PostgreSQL.
        return { entry: null, redisAvailable: false };
      }
    },

    async fillLinkNx(
      shortCode: string,
      entry: Extract<UrlCacheEntry, { state: "active" | "inactive" }>,
      expiresAt: Date | null,
      nowMs: number,
    ): Promise<void> {
      try {
        let ttlSeconds = URL_CACHE_TTL_SECONDS;
        if (expiresAt !== null) {
          const secondsRemaining = Math.floor((expiresAt.getTime() - nowMs) / 1000);
          if (secondsRemaining <= 0) {
            return;
          }
          ttlSeconds = Math.min(URL_CACHE_TTL_SECONDS, secondsRemaining);
        }

        await redis.setExNx(buildUrlCacheKey(shortCode), ttlSeconds, JSON.stringify(entry));
      } catch {
        // Cache fill failure must never abort a redirect response.
      }
    },

    async fillMissingNx(shortCode: string): Promise<void> {
      try {
        await redis.setExNx(
          buildUrlCacheKey(shortCode),
          URL_MISSING_TTL_SECONDS,
          JSON.stringify({ state: "missing" } satisfies UrlCacheEntry),
        );
      } catch {
        // Cache fill failure must never abort a 404 response.
      }
    },

    async invalidate(shortCode: string): Promise<boolean> {
      const key = buildUrlCacheKey(shortCode);
      const marker = JSON.stringify({ state: "invalidated" } satisfies UrlCacheEntry);

      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          await redis.setEx(key, URL_INVALIDATED_TTL_SECONDS, marker);
          return true;
        } catch {
          // Retry once on transient error; caller logs and returns warning if both fail.
        }
      }

      return false;
    },

    async clearMissing(shortCode: string): Promise<void> {
      try {
        await redis.del(buildUrlCacheKey(shortCode));
      } catch {
        // Best-effort cleanup; negative entries expire after 60 s.
      }
    },
  };
}
