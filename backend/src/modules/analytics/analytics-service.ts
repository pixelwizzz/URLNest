/**
 * Analytics business logic: UTC date range validation, zero-day timeseries filling,
 * and visitor-retention-aware unique visitor estimation.
 */

import {
  ANALYTICS_DEFAULT_RANGE_DAYS,
  ANALYTICS_MAX_RANGE_DAYS,
  ValidationError,
  type AnalyticsBreakdownResponse,
  type AnalyticsDimension,
  type AnalyticsRecentResponse,
  type AnalyticsSummaryResponse,
  type AnalyticsTimeseriesResponse,
  type AnalyticsTopUrlsResponse,
} from "@urlnest/shared";
import type { SettingsService } from "../settings/index.js";
import { computeUrlStatus } from "../urls/url-validator.js";
import type { AnalyticsRepository } from "./analytics-repository.js";

/** Milliseconds in a single UTC day. */
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Resolved inclusive UTC calendar date range (`YYYY-MM-DD`). */
export interface UtcDateRange {
  readonly from: string;
  readonly to: string;
}

/** Dependencies injected into AnalyticsService. */
export interface AnalyticsServiceOptions {
  readonly repository: AnalyticsRepository;
  readonly settingsService: SettingsService;
  readonly publicBaseUrl: string;
  readonly visitorTracking: boolean;
  readonly now?: () => number;
}

/** Public service contract exposed by the analytics module. */
export interface AnalyticsService {
  /** Returns global summary metrics and estimated unique visitors within retention. */
  getSummary(from?: string, to?: string): Promise<AnalyticsSummaryResponse>;
  /** Returns daily click counts with zero-click UTC days filled in. */
  getTimeseries(from?: string, to?: string, urlId?: bigint): Promise<AnalyticsTimeseriesResponse>;
  /** Returns dimension breakdown counts sorted descending by clicks. */
  getBreakdown(
    dimension: AnalyticsDimension,
    from?: string,
    to?: string,
    urlId?: bigint,
  ): Promise<AnalyticsBreakdownResponse>;
  /** Returns top non-deleted URLs ranked by clicks within the range. */
  getTopUrls(from?: string, to?: string, limit?: number): Promise<AnalyticsTopUrlsResponse>;
  /** Returns recent non-bot click events within the range. */
  getRecent(from?: string, to?: string, limit?: number): Promise<AnalyticsRecentResponse>;
}

/** Formats a UTC epoch timestamp as `YYYY-MM-DD`. */
export function formatUtcDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Parses a `YYYY-MM-DD` date strictly at `00:00:00.000Z`, throwing ValidationError if invalid. */
function parseUtcDateMs(rawDate: string, field: "from" | "to"): number {
  const parsed = Date.parse(`${rawDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed) || formatUtcDate(parsed) !== rawDate) {
    throw new ValidationError("Invalid calendar date.", [{ field, issue: "invalid_date" }]);
  }
  return parsed;
}

/** Validates and resolves `from`/`to` UTC date strings with 30-day default and 366-day max. */
export function resolveUtcDateRange(
  from: string | undefined,
  to: string | undefined,
  nowMs: number,
): UtcDateRange {
  const todayUtc = formatUtcDate(nowMs);
  const todayMs = Date.parse(`${todayUtc}T00:00:00.000Z`);

  const toDate = to ?? todayUtc;
  const toMs = parseUtcDateMs(toDate, "to");

  const fromDate = from ?? formatUtcDate(toMs - (ANALYTICS_DEFAULT_RANGE_DAYS - 1) * MS_PER_DAY);
  const fromMs = parseUtcDateMs(fromDate, "from");

  if (fromMs > toMs) {
    throw new ValidationError("`from` date must not be after `to` date.", [
      { field: "from", issue: "invalid_range" },
    ]);
  }

  const inclusiveDays = Math.floor((toMs - fromMs) / MS_PER_DAY) + 1;
  if (inclusiveDays > ANALYTICS_MAX_RANGE_DAYS) {
    throw new ValidationError(`Date range cannot exceed ${ANALYTICS_MAX_RANGE_DAYS} days.`, [
      { field: "from", issue: "range_too_large" },
    ]);
  }

  // Ensure future `to` dates are clamped or accepted cleanly; allow querying up to `toMs`.
  void todayMs;

  return { from: fromDate, to: toDate };
}

/** Generates every inclusive UTC `YYYY-MM-DD` string between `from` and `to`. */
export function enumerateUtcDates(from: string, to: string): string[] {
  const startMs = Date.parse(`${from}T00:00:00.000Z`);
  const endMs = Date.parse(`${to}T00:00:00.000Z`);
  const dates: string[] = [];

  for (let currentMs = startMs; currentMs <= endMs; currentMs += MS_PER_DAY) {
    dates.push(formatUtcDate(currentMs));
  }
  return dates;
}

/** Creates the analytics query service. */
export function createAnalyticsService(options: AnalyticsServiceOptions): AnalyticsService {
  const {
    repository,
    settingsService,
    publicBaseUrl,
    visitorTracking,
    now = () => Date.now(),
  } = options;

  return {
    async getSummary(from?: string, to?: string): Promise<AnalyticsSummaryResponse> {
      const nowMs = now();
      const range = resolveUtcDateRange(from, to, nowMs);

      const [totalUrls, totalClicks, settings] = await Promise.all([
        repository.countActiveUrls(),
        repository.sumClicks(range.from, range.to),
        settingsService.getSettings(),
      ]);

      // Return null when visitor tracking is off or the range starts older than retention.
      let uniqueVisitors: number | null = null;
      if (visitorTracking) {
        const todayMs = Date.parse(`${formatUtcDate(nowMs)}T00:00:00.000Z`);
        const cutoffDate = formatUtcDate(
          todayMs - (settings.visitorRetentionDays - 1) * MS_PER_DAY,
        );
        if (range.from >= cutoffDate) {
          uniqueVisitors = await repository.countDistinctVisitors(range.from, range.to);
        }
      }

      return {
        totalUrls,
        totalClicks,
        uniqueVisitors,
        uniqueIsEstimate: true,
      };
    },

    async getTimeseries(
      from?: string,
      to?: string,
      urlId?: bigint,
    ): Promise<AnalyticsTimeseriesResponse> {
      const range = resolveUtcDateRange(from, to, now());
      const rows = await repository.getTimeseries(range.from, range.to, urlId);

      const countsByDate = new Map<string, number>();
      for (const row of rows) {
        countsByDate.set(row.date, row.clicks);
      }

      const points = enumerateUtcDates(range.from, range.to).map((date) => ({
        date,
        clicks: countsByDate.get(date) ?? 0,
      }));

      return { points };
    },

    async getBreakdown(
      dimension: AnalyticsDimension,
      from?: string,
      to?: string,
      urlId?: bigint,
    ): Promise<AnalyticsBreakdownResponse> {
      const range = resolveUtcDateRange(from, to, now());
      const items = await repository.getBreakdown(dimension, range.from, range.to, urlId);
      return { items };
    },

    async getTopUrls(from?: string, to?: string, limit = 10): Promise<AnalyticsTopUrlsResponse> {
      const nowMs = now();
      const range = resolveUtcDateRange(from, to, nowMs);
      const rows = await repository.getTopUrls(range.from, range.to, limit);

      return {
        items: rows.map(({ urlRow, rangeClicks, allTimeClicks }) => ({
          url: {
            id: urlRow.id.toString(),
            shortCode: urlRow.shortCode,
            shortUrl: `${publicBaseUrl}/${urlRow.shortCode}`,
            originalUrl: urlRow.originalUrl,
            isCustom: urlRow.isCustom,
            status: computeUrlStatus(urlRow, nowMs),
            expiresAt: urlRow.expiresAt ? urlRow.expiresAt.toISOString() : null,
            createdAt: urlRow.createdAt.toISOString(),
            totalClicks: allTimeClicks,
          },
          clicks: rangeClicks,
        })),
      };
    },

    async getRecent(from?: string, to?: string, limit = 20): Promise<AnalyticsRecentResponse> {
      const range = resolveUtcDateRange(from, to, now());
      const rows = await repository.getRecentClicks(range.from, range.to, limit);

      return {
        items: rows.map((row) => ({
          shortCode: row.shortCode,
          clickedAt: row.clickedAt.toISOString(),
          country: row.country,
          device: row.device,
        })),
      };
    },
  };
}
