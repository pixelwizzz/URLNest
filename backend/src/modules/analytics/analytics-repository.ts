/**
 * PostgreSQL repository querying aggregated and recent non-bot analytics data.
 */

import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import {
  DependencyUnavailableError,
  type AnalyticsDimension,
  type DeviceType,
} from "@urlnest/shared";
import type { AppDatabase } from "../../database/client.js";
import {
  clickEvents,
  dailyAnalytics,
  dailyDimensionAnalytics,
  dailyVisitors,
  urls,
  type UrlRow,
} from "../../database/schema.js";

/** Daily click bucket row returned for timeseries rendering. */
export interface DailyClickCount {
  readonly date: string;
  readonly clicks: number;
}

/** Dimension breakdown row returned for country/device/browser/referrer queries. */
export interface DimensionBreakdownRow {
  readonly value: string;
  readonly clicks: number;
}

/** Top URL row pairing URL metadata with range clicks and all-time clicks. */
export interface TopUrlRepoRow {
  readonly urlRow: UrlRow;
  readonly rangeClicks: number;
  readonly allTimeClicks: number;
}

/** Recent non-bot click activity row. */
export interface RecentClickRepoRow {
  readonly shortCode: string;
  readonly clickedAt: Date;
  readonly country: string | null;
  readonly device: DeviceType;
}

/** Repository contract encapsulating analytics read queries. */
export interface AnalyticsRepository {
  /** Counts active (non-deleted) URLs. */
  countActiveUrls(): Promise<number>;
  /** Sums non-bot clicks in `daily_analytics` over `[fromDate, toDate]`. */
  sumClicks(fromDate: string, toDate: string): Promise<number>;
  /** Counts distinct visitor hashes in `daily_visitors` over `[fromDate, toDate]`. */
  countDistinctVisitors(fromDate: string, toDate: string): Promise<number>;
  /** Queries daily click totals over `[fromDate, toDate]`, optionally scoped to one URL. */
  getTimeseries(fromDate: string, toDate: string, urlId?: bigint): Promise<DailyClickCount[]>;
  /** Queries top dimension values over `[fromDate, toDate]`, optionally scoped to one URL. */
  getBreakdown(
    dimension: AnalyticsDimension,
    fromDate: string,
    toDate: string,
    urlId?: bigint,
  ): Promise<DimensionBreakdownRow[]>;
  /** Queries non-deleted URLs ranked by clicks within `[fromDate, toDate]`. */
  getTopUrls(fromDate: string, toDate: string, limit: number): Promise<TopUrlRepoRow[]>;
  /** Queries recent non-bot click events within `[fromDate, toDate]`. */
  getRecentClicks(fromDate: string, toDate: string, limit: number): Promise<RecentClickRepoRow[]>;
}

/** Creates a Drizzle-backed AnalyticsRepository. */
export function createAnalyticsRepository(db: AppDatabase): AnalyticsRepository {
  return {
    async countActiveUrls(): Promise<number> {
      try {
        const [row] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(urls)
          .where(isNull(urls.deletedAt));
        return row?.count ?? 0;
      } catch (error: unknown) {
        throw new DependencyUnavailableError("Failed to count URLs.", error);
      }
    },

    async sumClicks(fromDate: string, toDate: string): Promise<number> {
      try {
        const [row] = await db
          .select({
            total: sql<number>`coalesce(sum(${dailyAnalytics.totalClicks}), 0)::int`,
          })
          .from(dailyAnalytics)
          .where(and(gte(dailyAnalytics.date, fromDate), lte(dailyAnalytics.date, toDate)));
        return row?.total ?? 0;
      } catch (error: unknown) {
        throw new DependencyUnavailableError("Failed to sum click analytics.", error);
      }
    },

    async countDistinctVisitors(fromDate: string, toDate: string): Promise<number> {
      try {
        const [row] = await db
          .select({
            total: sql<number>`count(distinct ${dailyVisitors.visitorHash})::int`,
          })
          .from(dailyVisitors)
          .where(and(gte(dailyVisitors.date, fromDate), lte(dailyVisitors.date, toDate)));
        return row?.total ?? 0;
      } catch (error: unknown) {
        throw new DependencyUnavailableError("Failed to count unique visitors.", error);
      }
    },

    async getTimeseries(
      fromDate: string,
      toDate: string,
      urlId?: bigint,
    ): Promise<DailyClickCount[]> {
      try {
        const conditions = [gte(dailyAnalytics.date, fromDate), lte(dailyAnalytics.date, toDate)];
        if (urlId !== undefined) {
          conditions.push(eq(dailyAnalytics.urlId, urlId));
        }

        const rows = await db
          .select({
            date: dailyAnalytics.date,
            clicks: sql<number>`coalesce(sum(${dailyAnalytics.totalClicks}), 0)::int`,
          })
          .from(dailyAnalytics)
          .where(and(...conditions))
          .groupBy(dailyAnalytics.date)
          .orderBy(dailyAnalytics.date);

        return rows;
      } catch (error: unknown) {
        throw new DependencyUnavailableError("Failed to query timeseries analytics.", error);
      }
    },

    async getBreakdown(
      dimension: AnalyticsDimension,
      fromDate: string,
      toDate: string,
      urlId?: bigint,
    ): Promise<DimensionBreakdownRow[]> {
      try {
        const conditions = [
          eq(dailyDimensionAnalytics.dimension, dimension),
          gte(dailyDimensionAnalytics.date, fromDate),
          lte(dailyDimensionAnalytics.date, toDate),
        ];
        if (urlId !== undefined) {
          conditions.push(eq(dailyDimensionAnalytics.urlId, urlId));
        }

        const rows = await db
          .select({
            value: dailyDimensionAnalytics.value,
            clicks: sql<number>`coalesce(sum(${dailyDimensionAnalytics.clicks}), 0)::int`,
          })
          .from(dailyDimensionAnalytics)
          .where(and(...conditions))
          .groupBy(dailyDimensionAnalytics.value)
          .orderBy(
            desc(sql`sum(${dailyDimensionAnalytics.clicks})`),
            dailyDimensionAnalytics.value,
          );

        return rows;
      } catch (error: unknown) {
        throw new DependencyUnavailableError("Failed to query breakdown analytics.", error);
      }
    },

    async getTopUrls(fromDate: string, toDate: string, limit: number): Promise<TopUrlRepoRow[]> {
      try {
        const result = await db.execute<{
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
          range_clicks: number | string;
          all_time_clicks: number | string;
        }>(sql`
          SELECT
            u.*,
            COALESCE(SUM(da_range.total_clicks), 0)::bigint AS range_clicks,
            COALESCE((SELECT SUM(da_all.total_clicks) FROM daily_analytics da_all WHERE da_all.url_id = u.id), 0)::bigint AS all_time_clicks
          FROM urls u
          INNER JOIN daily_analytics da_range
            ON da_range.url_id = u.id
            AND da_range.date >= ${fromDate}::date
            AND da_range.date <= ${toDate}::date
          WHERE u.deleted_at IS NULL
          GROUP BY u.id
          ORDER BY range_clicks DESC, u.created_at DESC, u.id DESC
          LIMIT ${limit}
        `);

        return result.rows.map((r) => ({
          urlRow: {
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
          rangeClicks: Number(r.range_clicks),
          allTimeClicks: Number(r.all_time_clicks),
        }));
      } catch (error: unknown) {
        throw new DependencyUnavailableError("Failed to query top URLs.", error);
      }
    },

    async getRecentClicks(
      fromDate: string,
      toDate: string,
      limit: number,
    ): Promise<RecentClickRepoRow[]> {
      try {
        const startTs = new Date(`${fromDate}T00:00:00.000Z`);
        const endTs = new Date(`${toDate}T23:59:59.999Z`);

        const rows = await db
          .select({
            shortCode: urls.shortCode,
            clickedAt: clickEvents.clickedAt,
            country: clickEvents.country,
            device: clickEvents.device,
          })
          .from(clickEvents)
          .innerJoin(urls, eq(clickEvents.urlId, urls.id))
          .where(
            and(
              eq(clickEvents.isBot, false),
              gte(clickEvents.clickedAt, startTs),
              lte(clickEvents.clickedAt, endTs),
            ),
          )
          .orderBy(desc(clickEvents.clickedAt), desc(clickEvents.id))
          .limit(limit);

        return rows.map((row) => ({
          shortCode: row.shortCode,
          clickedAt: row.clickedAt,
          country: row.country,
          device: row.device as DeviceType,
        }));
      } catch (error: unknown) {
        throw new DependencyUnavailableError("Failed to query recent clicks.", error);
      }
    },
  };
}
