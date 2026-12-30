/**
 * Shared Zod schemas for Redis cache entries stored under `urlnest:url:{code}`.
 */

import { z } from "zod";

/** Cached active or inactive link record stored in Redis. */
export const CachedLinkEntrySchema = z.object({
  state: z.enum(["active", "inactive"]),
  urlId: z.string().min(1),
  originalUrl: z.string().min(1),
  expiresAt: z.string().datetime().nullable(),
});

/** Negative cache entry indicating an unknown short code. */
export const CachedMissingEntrySchema = z.object({
  state: z.literal("missing"),
});

/** Short-lived marker preventing stale concurrent fills after an edit or delete. */
export const CachedInvalidatedEntrySchema = z.object({
  state: z.literal("invalidated"),
});

/** Discriminated union of all valid `urlnest:url:{code}` Redis cache payloads. */
export const UrlCacheEntrySchema = z.discriminatedUnion("state", [
  CachedLinkEntrySchema,
  CachedMissingEntrySchema,
  CachedInvalidatedEntrySchema,
]);

/** Parsed Redis cache entry for a short code. */
export type UrlCacheEntry = z.infer<typeof UrlCacheEntrySchema>;
