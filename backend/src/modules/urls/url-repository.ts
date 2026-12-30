/**
 * PostgreSQL repository for URL persistence, sequence allocation, cursor pagination,
 * trigram search, click-total joins, and soft deletion.
 */

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { DependencyUnavailableError, ValidationError, type ListUrlsQuery } from "@urlnest/shared";
import type { AppDatabase } from "../../database/client.js";
import { dailyAnalytics, urls, type UrlRow } from "../../database/schema.js";

/** Internal error indicating `short_code` hit a PostgreSQL unique constraint. */
export class ShortCodeUniqueViolationError extends Error {
  /** Creates a unique-violation signal for custom aliases or Base62 collision retries. */
  public constructor() {
    super("Short code already exists.");
    this.name = "ShortCodeUniqueViolationError";
  }
}

/** Parameters required to insert a new URL record. */
export interface InsertUrlParams {
  readonly id?: bigint;
  readonly shortCode: string;
  readonly originalUrl: string;
  readonly userId: bigint;
  readonly isCustom: boolean;
  readonly expiresAt: Date | null;
}

/** Mutable fields accepted when updating a URL record. */
export interface UpdateUrlParams {
  readonly originalUrl?: string;
  readonly expiresAt?: Date | null;
  readonly isActive?: boolean;
  readonly updatedAt: Date;
}

/** URL row paired with aggregated non-bot click total from `daily_analytics`. */
export interface UrlRowWithClicks {
  readonly row: UrlRow;
  readonly totalClicks: number;
}

/** Result returned by paginated URL list queries. */
export interface ListUrlsRepoResult {
  readonly items: UrlRowWithClicks[];
  readonly nextCursor: string | null;
}

/** Zod schema validating opaque base64url cursor payloads. */
const UrlCursorPayloadSchema = z.object({
  createdAt: z.string().datetime(),
  id: z.string().regex(/^\d+$/),
  totalClicks: z.number().int().nonnegative().optional(),
});

/** Repository contract for URL management and redirect lookups. */
export interface UrlRepository {
  /** Allocates the next value from `urls_id_seq` for Base62 encoding. */
  allocateNextUrlId(): Promise<bigint>;
  /** Inserts a new URL row, throwing ShortCodeUniqueViolationError on duplicate short_code. */
  insertUrl(params: InsertUrlParams): Promise<UrlRow>;
  /** Finds a non-deleted URL row with total clicks by numeric ID. */
  findActiveById(id: bigint): Promise<UrlRowWithClicks | undefined>;
  /** Finds any URL row by case-sensitive short code (including soft-deleted for HTTP 410). */
  findByShortCode(shortCode: string): Promise<UrlRow | undefined>;
  /** Lists non-deleted URLs with search, status filtering, sorting, and keyset pagination. */
  listUrls(query: ListUrlsQuery, nowDate: Date): Promise<ListUrlsRepoResult>;
  /** Updates a non-deleted URL row, returning undefined if missing. */
  updateUrl(id: bigint, patch: UpdateUrlParams): Promise<UrlRowWithClicks | undefined>;
  /** Soft-deletes a non-deleted URL row, returning the deleted row or undefined. */
  softDeleteUrl(id: bigint, deletedAt: Date): Promise<UrlRow | undefined>;
}

/** Extracts the PostgreSQL SQLSTATE error code from Drizzle/pg wrapped errors. */
function getPostgresErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as { code?: unknown; cause?: unknown };
  if (typeof record.code === "string") return record.code;
  if (record.cause !== undefined) return getPostgresErrorCode(record.cause);
  return undefined;
}

/** Maps database connectivity or constraint errors to typed application errors. */
function wrapDatabaseError(error: unknown): never {
  if (error instanceof ShortCodeUniqueViolationError || error instanceof ValidationError) {
    throw error;
  }
  const code = getPostgresErrorCode(error);
  if (code === "23505") {
    throw new ShortCodeUniqueViolationError();
  }
  throw new DependencyUnavailableError("Database operation failed.", error);
}

/** Encodes a keyset pagination cursor from a URL row and its totalClicks. */
function encodeCursor(item: UrlRowWithClicks): string {
  const payload = {
    createdAt: item.row.createdAt.toISOString(),
    id: item.row.id.toString(),
    totalClicks: item.totalClicks,
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/** Decodes and validates a keyset pagination cursor, throwing ValidationError if tampered. */
function decodeCursor(cursor: string): { createdAt: Date; id: bigint; totalClicks: number } {
  try {
    const rawJson: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const parsed = UrlCursorPayloadSchema.parse(rawJson);
    return {
      createdAt: new Date(parsed.createdAt),
      id: BigInt(parsed.id),
      totalClicks: parsed.totalClicks ?? 0,
    };
  } catch {
    throw new ValidationError("Invalid pagination cursor.", [
      { field: "cursor", issue: "invalid_cursor" },
    ]);
  }
}

/** Fetches summed `daily_analytics.total_clicks` per URL ID in a single batch query. */
async function fetchTotalClicksMap(
  db: AppDatabase,
  urlIds: bigint[],
): Promise<Map<bigint, number>> {
  const totals = new Map<bigint, number>();
  if (urlIds.length === 0) return totals;

  const rows = await db
    .select({
      urlId: dailyAnalytics.urlId,
      total: sql<number>`coalesce(sum(${dailyAnalytics.totalClicks}), 0)::int`,
    })
    .from(dailyAnalytics)
    .where(inArray(dailyAnalytics.urlId, urlIds))
    .groupBy(dailyAnalytics.urlId);

  for (const row of rows) {
    totals.set(row.urlId, row.total);
  }
  return totals;
}

/** Creates a Drizzle-backed UrlRepository. */
export function createUrlRepository(db: AppDatabase): UrlRepository {
  return {
    async allocateNextUrlId(): Promise<bigint> {
      try {
        const result = await db.execute<{ id: string }>(sql`SELECT nextval('urls_id_seq') AS id`);
        const rawId = result.rows[0]?.id;
        if (!rawId) {
          throw new DependencyUnavailableError("Failed to allocate URL sequence ID.");
        }
        return BigInt(rawId);
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async insertUrl(params: InsertUrlParams): Promise<UrlRow> {
      try {
        const [created] = await db
          .insert(urls)
          .values({
            ...(params.id !== undefined ? { id: params.id } : {}),
            shortCode: params.shortCode,
            originalUrl: params.originalUrl,
            userId: params.userId,
            isCustom: params.isCustom,
            expiresAt: params.expiresAt,
          })
          .returning();

        if (!created) {
          throw new DependencyUnavailableError("Failed to insert URL.");
        }
        return created;
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async findActiveById(id: bigint): Promise<UrlRowWithClicks | undefined> {
      try {
        const [row] = await db
          .select()
          .from(urls)
          .where(and(eq(urls.id, id), isNull(urls.deletedAt)))
          .limit(1);
        if (!row) return undefined;

        const clicksMap = await fetchTotalClicksMap(db, [row.id]);
        return { row, totalClicks: clicksMap.get(row.id) ?? 0 };
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async findByShortCode(shortCode: string): Promise<UrlRow | undefined> {
      try {
        const [row] = await db.select().from(urls).where(eq(urls.shortCode, shortCode)).limit(1);
        return row;
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async listUrls(query: ListUrlsQuery, nowDate: Date): Promise<ListUrlsRepoResult> {
      try {
        // Build SQL predicates dynamically using Drizzle parameterized sql templates.
        const whereParts = [sql`u.deleted_at IS NULL`];

        if (query.search && query.search.length > 0) {
          const pattern = `%${query.search}%`;
          whereParts.push(sql`(u.short_code ILIKE ${pattern} OR u.original_url ILIKE ${pattern})`);
        }

        if (query.status === "active") {
          whereParts.push(
            sql`u.is_active = true AND (u.expires_at IS NULL OR u.expires_at > ${nowDate})`,
          );
        } else if (query.status === "inactive") {
          whereParts.push(sql`u.is_active = false`);
        } else if (query.status === "expired") {
          whereParts.push(
            sql`u.is_active = true AND u.expires_at IS NOT NULL AND u.expires_at <= ${nowDate}`,
          );
        }

        const isAsc = query.order === "asc";
        const whereSql = sql.join(whereParts, sql` AND `);

        let cursorSql = sql`TRUE`;
        if (query.cursor) {
          const decoded = decodeCursor(query.cursor);
          if (query.sort === "totalClicks") {
            cursorSql = isAsc
              ? sql`(total_clicks > ${decoded.totalClicks} OR (total_clicks = ${decoded.totalClicks} AND (created_at > ${decoded.createdAt} OR (created_at = ${decoded.createdAt} AND id > ${decoded.id}))))`
              : sql`(total_clicks < ${decoded.totalClicks} OR (total_clicks = ${decoded.totalClicks} AND (created_at < ${decoded.createdAt} OR (created_at = ${decoded.createdAt} AND id < ${decoded.id}))))`;
          } else {
            cursorSql = isAsc
              ? sql`(created_at > ${decoded.createdAt} OR (created_at = ${decoded.createdAt} AND id > ${decoded.id}))`
              : sql`(created_at < ${decoded.createdAt} OR (created_at = ${decoded.createdAt} AND id < ${decoded.id}))`;
          }
        }

        const orderSql =
          query.sort === "totalClicks"
            ? isAsc
              ? sql`total_clicks ASC, created_at ASC, id ASC`
              : sql`total_clicks DESC, created_at DESC, id DESC`
            : isAsc
              ? sql`created_at ASC, id ASC`
              : sql`created_at DESC, id DESC`;

        const rawResult = await db.execute<{
          id: string;
          short_code: string;
          original_url: string;
          user_id: string;
          is_custom: boolean;
          is_active: boolean;
          expires_at: Date | string | null;
          created_at: Date | string;
          updated_at: Date | string;
          deleted_at: Date | string | null;
          total_clicks: number | string;
        }>(sql`
          WITH url_totals AS (
            SELECT
              u.id,
              u.short_code,
              u.original_url,
              u.user_id,
              u.is_custom,
              u.is_active,
              u.expires_at,
              u.created_at,
              u.updated_at,
              u.deleted_at,
              COALESCE(SUM(da.total_clicks), 0)::bigint AS total_clicks
            FROM urls u
            LEFT JOIN daily_analytics da ON da.url_id = u.id
            WHERE ${whereSql}
            GROUP BY u.id
          )
          SELECT *
          FROM url_totals
          WHERE ${cursorSql}
          ORDER BY ${orderSql}
          LIMIT ${query.limit + 1}
        `);

        const fetched: UrlRowWithClicks[] = rawResult.rows.map((r) => ({
          row: {
            id: BigInt(r.id),
            shortCode: r.short_code,
            originalUrl: r.original_url,
            userId: BigInt(r.user_id),
            isCustom: r.is_custom,
            isActive: r.is_active,
            expiresAt: r.expires_at ? new Date(r.expires_at) : null,
            createdAt: new Date(r.created_at),
            updatedAt: new Date(r.updated_at),
            deletedAt: r.deleted_at ? new Date(r.deleted_at) : null,
          },
          totalClicks: Number(r.total_clicks),
        }));

        const hasMore = fetched.length > query.limit;
        const items = hasMore ? fetched.slice(0, query.limit) : fetched;
        const lastItem = items[items.length - 1];
        const nextCursor = hasMore && lastItem ? encodeCursor(lastItem) : null;

        return { items, nextCursor };
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async updateUrl(id: bigint, patch: UpdateUrlParams): Promise<UrlRowWithClicks | undefined> {
      try {
        const [updated] = await db
          .update(urls)
          .set({
            ...(patch.originalUrl !== undefined ? { originalUrl: patch.originalUrl } : {}),
            ...(patch.expiresAt !== undefined ? { expiresAt: patch.expiresAt } : {}),
            ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
            updatedAt: patch.updatedAt,
          })
          .where(and(eq(urls.id, id), isNull(urls.deletedAt)))
          .returning();
        if (!updated) return undefined;

        const clicksMap = await fetchTotalClicksMap(db, [updated.id]);
        return { row: updated, totalClicks: clicksMap.get(updated.id) ?? 0 };
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async softDeleteUrl(id: bigint, deletedAt: Date): Promise<UrlRow | undefined> {
      try {
        const [deleted] = await db
          .update(urls)
          .set({
            deletedAt,
            isActive: false,
            updatedAt: deletedAt,
          })
          .where(and(eq(urls.id, id), isNull(urls.deletedAt)))
          .returning();
        return deleted;
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },
  };
}
