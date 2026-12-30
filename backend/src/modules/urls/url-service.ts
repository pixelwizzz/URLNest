/**
 * URL management and redirect resolution service.
 * Orchestrates Base62 generation, validation, Redis cache-aside, and invalidation.
 */

import {
  AliasTakenError,
  DependencyUnavailableError,
  NotFoundError,
  type CreateUrlRequest,
  type ListUrlsQuery,
  type ListUrlsResponse,
  type UpdateUrlRequest,
  type UpdateUrlResponse,
  type UrlObject,
} from "@urlnest/shared";
import type { UrlRow } from "../../database/schema.js";
import { encodeBase62 } from "./base62.js";
import type { UrlCache } from "./url-cache.js";
import { ShortCodeUniqueViolationError, type UrlRepository } from "./url-repository.js";
import {
  computeUrlStatus,
  isReservedShortCode,
  isValidRedirectCode,
  parseFutureExpiry,
  validateAndNormalizeOriginalUrl,
} from "./url-validator.js";

/** Maximum attempts to allocate a non-colliding Base62 code from `urls_id_seq`. */
export const MAX_CODE_GENERATION_ATTEMPTS = 5;

/** Outcome returned when resolving a public `/:code` redirect request. */
export type RedirectResolution =
  | { readonly outcome: "redirect"; readonly originalUrl: string; readonly urlId: string }
  | { readonly outcome: "gone" }
  | { readonly outcome: "missing" };

/** Optional logger interface for recording cache invalidation failures without Fastify coupling. */
export interface UrlServiceLogger {
  error(obj: Record<string, unknown>, message: string): void;
}

/** Dependencies injected into UrlService. */
export interface UrlServiceOptions {
  readonly repository: UrlRepository;
  readonly cache: UrlCache;
  readonly publicBaseUrl: string;
  readonly logger?: UrlServiceLogger;
  readonly now?: () => number;
}

/** Public service contract exposed by the URLs module. */
export interface UrlService {
  /** Creates a short URL using an optional custom alias or Base62 sequence generation. */
  createUrl(userId: bigint, input: CreateUrlRequest): Promise<UrlObject>;
  /** Lists non-deleted short URLs with search, status filtering, sorting, and cursor pagination. */
  listUrls(query: ListUrlsQuery): Promise<ListUrlsResponse>;
  /** Fetches a single non-deleted short URL by ID. */
  getUrlById(id: bigint): Promise<UrlObject>;
  /** Updates a URL, invalidates Redis cache, and returns an optional warning on cache failure. */
  updateUrl(id: bigint, input: UpdateUrlRequest): Promise<UpdateUrlResponse>;
  /** Soft-deletes a URL and invalidates Redis cache. */
  deleteUrl(id: bigint): Promise<void>;
  /** Resolves a short code via Redis cache-aside with PostgreSQL fallback. */
  resolveRedirect(shortCode: string): Promise<RedirectResolution>;
}

/** Converts a database `urls` row and its click total into the public API `UrlObject`. */
function toUrlObject(
  row: UrlRow,
  publicBaseUrl: string,
  nowMs: number,
  totalClicks = 0,
): UrlObject {
  return {
    id: row.id.toString(),
    shortCode: row.shortCode,
    shortUrl: `${publicBaseUrl}/${row.shortCode}`,
    originalUrl: row.originalUrl,
    isCustom: row.isCustom,
    status: computeUrlStatus(row, nowMs),
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    totalClicks,
  };
}

/** Creates the URL management and redirect service. */
export function createUrlService(options: UrlServiceOptions): UrlService {
  const { repository, cache, publicBaseUrl, logger, now = () => Date.now() } = options;

  /** Inserts an auto-generated Base62 URL, retrying up to 5 times on reserved/alias collisions. */
  async function createGeneratedUrl(
    userId: bigint,
    originalUrl: string,
    expiresAt: Date | null,
  ): Promise<UrlRow> {
    for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
      const nextId = await repository.allocateNextUrlId();
      const shortCode = encodeBase62(nextId);

      // Skip IDs whose Base62 representation matches a reserved application route.
      if (isReservedShortCode(shortCode)) {
        continue;
      }

      try {
        return await repository.insertUrl({
          id: nextId,
          shortCode,
          originalUrl,
          userId,
          isCustom: false,
          expiresAt,
        });
      } catch (error: unknown) {
        if (error instanceof ShortCodeUniqueViolationError) {
          continue;
        }
        throw error;
      }
    }

    throw new DependencyUnavailableError("Unable to allocate a unique short code after retries.");
  }

  return {
    async createUrl(userId: bigint, input: CreateUrlRequest): Promise<UrlObject> {
      const nowMs = now();
      const normalizedUrl = validateAndNormalizeOriginalUrl(input.originalUrl, publicBaseUrl);
      const parsedExpiry = parseFutureExpiry(input.expiresAt, nowMs) ?? null;

      let created: UrlRow;
      if (input.alias !== undefined) {
        try {
          created = await repository.insertUrl({
            shortCode: input.alias,
            originalUrl: normalizedUrl,
            userId,
            isCustom: true,
            expiresAt: parsedExpiry,
          });
        } catch (error: unknown) {
          if (error instanceof ShortCodeUniqueViolationError) {
            throw new AliasTakenError();
          }
          throw error;
        }
      } else {
        created = await createGeneratedUrl(userId, normalizedUrl, parsedExpiry);
      }

      // Clear any negative cache entry so the new link works immediately.
      await cache.clearMissing(created.shortCode);

      return toUrlObject(created, publicBaseUrl, nowMs);
    },

    async listUrls(query: ListUrlsQuery): Promise<ListUrlsResponse> {
      const nowMs = now();
      const result = await repository.listUrls(query, new Date(nowMs));
      return {
        items: result.items.map((item) =>
          toUrlObject(item.row, publicBaseUrl, nowMs, item.totalClicks),
        ),
        nextCursor: result.nextCursor,
      };
    },

    async getUrlById(id: bigint): Promise<UrlObject> {
      const found = await repository.findActiveById(id);
      if (!found) {
        throw new NotFoundError("Short URL not found.");
      }
      return toUrlObject(found.row, publicBaseUrl, now(), found.totalClicks);
    },

    async updateUrl(id: bigint, input: UpdateUrlRequest): Promise<UpdateUrlResponse> {
      const nowMs = now();
      const normalizedUrl =
        input.originalUrl !== undefined
          ? validateAndNormalizeOriginalUrl(input.originalUrl, publicBaseUrl)
          : undefined;
      const parsedExpiry = parseFutureExpiry(input.expiresAt, nowMs);

      const updated = await repository.updateUrl(id, {
        ...(normalizedUrl !== undefined ? { originalUrl: normalizedUrl } : {}),
        ...(parsedExpiry !== undefined ? { expiresAt: parsedExpiry } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(nowMs),
      });

      if (!updated) {
        throw new NotFoundError("Short URL not found.");
      }

      const invalidated = await cache.invalidate(updated.row.shortCode);
      const urlObject = toUrlObject(updated.row, publicBaseUrl, nowMs, updated.totalClicks);

      if (!invalidated) {
        logger?.error(
          { urlId: updated.row.id.toString(), shortCode: updated.row.shortCode },
          "Failed to invalidate Redis cache entry after URL update",
        );
        return {
          ...urlObject,
          warning:
            "URL updated, but the cache entry could not be cleared. Cached redirects may take up to 1 hour to refresh.",
        };
      }

      return urlObject;
    },

    async deleteUrl(id: bigint): Promise<void> {
      const deleted = await repository.softDeleteUrl(id, new Date(now()));
      if (!deleted) {
        throw new NotFoundError("Short URL not found.");
      }

      const invalidated = await cache.invalidate(deleted.shortCode);
      if (!invalidated) {
        logger?.error(
          { urlId: deleted.id.toString(), shortCode: deleted.shortCode },
          "Failed to invalidate Redis cache entry after URL deletion",
        );
      }
    },

    async resolveRedirect(shortCode: string): Promise<RedirectResolution> {
      if (!isValidRedirectCode(shortCode)) {
        return { outcome: "missing" };
      }

      const nowMs = now();
      const cacheResult = await cache.get(shortCode);
      const cached = cacheResult.entry;

      // Serve directly from cache when a concrete entry exists and is not an invalidation marker.
      if (cached !== null && cached.state !== "invalidated") {
        if (cached.state === "missing") {
          return { outcome: "missing" };
        }
        if (cached.state === "inactive") {
          return { outcome: "gone" };
        }
        // Always re-check expiresAt on every cache hit.
        if (cached.expiresAt !== null && new Date(cached.expiresAt).getTime() <= nowMs) {
          return { outcome: "gone" };
        }
        return {
          outcome: "redirect",
          originalUrl: cached.originalUrl,
          urlId: cached.urlId,
        };
      }

      // Fall back to PostgreSQL on cache miss, Redis outage, or active invalidation marker.
      const row = await repository.findByShortCode(shortCode);
      const wasInvalidated = cached?.state === "invalidated";

      if (!row) {
        if (cacheResult.redisAvailable && !wasInvalidated) {
          await cache.fillMissingNx(shortCode);
        }
        return { outcome: "missing" };
      }

      const status = computeUrlStatus(row, nowMs);

      // Do not refill Redis when reading past an active invalidation marker.
      if (cacheResult.redisAvailable && !wasInvalidated) {
        if (status === "active") {
          await cache.fillLinkNx(
            shortCode,
            {
              state: "active",
              urlId: row.id.toString(),
              originalUrl: row.originalUrl,
              expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
            },
            row.expiresAt,
            nowMs,
          );
        } else {
          await cache.fillLinkNx(
            shortCode,
            {
              state: "inactive",
              urlId: row.id.toString(),
              originalUrl: row.originalUrl,
              expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
            },
            null,
            nowMs,
          );
        }
      }

      if (status !== "active") {
        return { outcome: "gone" };
      }

      return {
        outcome: "redirect",
        originalUrl: row.originalUrl,
        urlId: row.id.toString(),
      };
    },
  };
}
