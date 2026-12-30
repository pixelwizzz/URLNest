/**
 * Shared Zod schemas and inferred TypeScript types for analytics endpoints.
 */

import { z } from "zod";
import { DeviceTypeSchema } from "./events.js";
import { UrlObjectSchema } from "./urls.js";

/** Maximum inclusive UTC day span permitted in a single analytics query. */
export const ANALYTICS_MAX_RANGE_DAYS = 366;

/** Default number of trailing UTC days queried when `from` / `to` are omitted. */
export const ANALYTICS_DEFAULT_RANGE_DAYS = 30;

/** Strict `YYYY-MM-DD` UTC calendar date format. */
export const UtcDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.");

/** Dimension names supported by `/api/v1/analytics/breakdown`. */
export const AnalyticsDimensionSchema = z.enum(["country", "device", "browser", "referrer"]);

/** Analytics breakdown dimension type. */
export type AnalyticsDimension = z.infer<typeof AnalyticsDimensionSchema>;

/** Common `from` / `to` UTC date range query parameters. */
export const AnalyticsDateRangeQuerySchema = z.object({
  from: UtcDateStringSchema.optional(),
  to: UtcDateStringSchema.optional(),
});

/** Query parameters for `/api/v1/analytics/timeseries`. */
export const AnalyticsTimeseriesQuerySchema = AnalyticsDateRangeQuerySchema.extend({
  urlId: z.string().regex(/^\d+$/).optional(),
});

/** Query parameters for `/api/v1/analytics/breakdown`. */
export const AnalyticsBreakdownQuerySchema = AnalyticsDateRangeQuerySchema.extend({
  dimension: AnalyticsDimensionSchema,
  urlId: z.string().regex(/^\d+$/).optional(),
});

/** Query parameters for `/api/v1/analytics/top-urls`. */
export const AnalyticsTopUrlsQuerySchema = AnalyticsDateRangeQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

/** Query parameters for `/api/v1/analytics/recent`. */
export const AnalyticsRecentQuerySchema = AnalyticsDateRangeQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** Response payload for `GET /api/v1/analytics/summary`. */
export const AnalyticsSummaryResponseSchema = z.object({
  totalUrls: z.number().int().nonnegative(),
  totalClicks: z.number().int().nonnegative(),
  uniqueVisitors: z.number().int().nonnegative().nullable(),
  uniqueIsEstimate: z.literal(true),
});

/** Analytics summary payload. */
export type AnalyticsSummaryResponse = z.infer<typeof AnalyticsSummaryResponseSchema>;

/** Single UTC day bucket inside a timeseries response. */
export const TimeseriesPointSchema = z.object({
  date: UtcDateStringSchema,
  clicks: z.number().int().nonnegative(),
});

/** Response payload for `GET /api/v1/analytics/timeseries`. */
export const AnalyticsTimeseriesResponseSchema = z.object({
  points: z.array(TimeseriesPointSchema),
});

/** Analytics timeseries payload. */
export type AnalyticsTimeseriesResponse = z.infer<typeof AnalyticsTimeseriesResponseSchema>;

/** Single value bucket inside a dimension breakdown response. */
export const BreakdownItemSchema = z.object({
  value: z.string().min(1),
  clicks: z.number().int().nonnegative(),
});

/** Response payload for `GET /api/v1/analytics/breakdown`. */
export const AnalyticsBreakdownResponseSchema = z.object({
  items: z.array(BreakdownItemSchema),
});

/** Analytics dimension breakdown payload. */
export type AnalyticsBreakdownResponse = z.infer<typeof AnalyticsBreakdownResponseSchema>;

/** Single top-URL entry pairing the URL object with range clicks. */
export const TopUrlItemSchema = z.object({
  url: UrlObjectSchema,
  clicks: z.number().int().nonnegative(),
});

/** Response payload for `GET /api/v1/analytics/top-urls`. */
export const AnalyticsTopUrlsResponseSchema = z.object({
  items: z.array(TopUrlItemSchema),
});

/** Analytics top-URLs payload. */
export type AnalyticsTopUrlsResponse = z.infer<typeof AnalyticsTopUrlsResponseSchema>;

/** Single recent non-bot click item for live activity feeds. */
export const RecentClickItemSchema = z.object({
  shortCode: z.string().min(1),
  clickedAt: z.string().datetime(),
  country: z.string().nullable(),
  device: DeviceTypeSchema,
});

/** Response payload for `GET /api/v1/analytics/recent`. */
export const AnalyticsRecentResponseSchema = z.object({
  items: z.array(RecentClickItemSchema),
});

/** Analytics recent clicks payload. */
export type AnalyticsRecentResponse = z.infer<typeof AnalyticsRecentResponseSchema>;
