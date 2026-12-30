/**
 * Unit tests for analytics date range validation, zero-day timeseries filling,
 * and visitor-retention gating.
 */

import { describe, expect, it } from "vitest";
import { ValidationError } from "@urlnest/shared";
import {
  createAnalyticsService,
  enumerateUtcDates,
  resolveUtcDateRange,
  type AnalyticsRepository,
} from "../modules/analytics/index.js";
import type { SettingsService } from "../modules/settings/index.js";

/** Creates a lightweight stub AnalyticsRepository for pure service logic tests. */
function createStubAnalyticsRepo(
  overrides: Partial<AnalyticsRepository> = {},
): AnalyticsRepository {
  return {
    countActiveUrls: () => Promise.resolve(3),
    sumClicks: () => Promise.resolve(42),
    countDistinctVisitors: () => Promise.resolve(19),
    getTimeseries: () =>
      Promise.resolve([
        { date: "2026-12-27", clicks: 5 },
        { date: "2026-12-29", clicks: 12 },
      ]),
    getBreakdown: () => Promise.resolve([]),
    getTopUrls: () => Promise.resolve([]),
    getRecentClicks: () => Promise.resolve([]),
    ...overrides,
  };
}

const STUB_SETTINGS: SettingsService = {
  getSettings: () =>
    Promise.resolve({
      rawRetentionDays: 90,
      visitorRetentionDays: 30,
      updatedAt: "2026-12-29T00:00:00.000Z",
    }),
  updateSettings: (input) =>
    Promise.resolve({
      rawRetentionDays: input.rawRetentionDays ?? 90,
      visitorRetentionDays: input.visitorRetentionDays ?? 30,
      updatedAt: "2026-12-29T00:00:00.000Z",
    }),
};

describe("analytics date ranges and timeseries zero-filling", () => {
  const nowMs = Date.parse("2026-12-29T12:00:00.000Z");

  it("defaults to 30 UTC days and rejects inverted or oversized ranges", () => {
    const defaultRange = resolveUtcDateRange(undefined, undefined, nowMs);
    expect(defaultRange).toEqual({ from: "2026-11-30", to: "2026-12-29" });
    expect(enumerateUtcDates(defaultRange.from, defaultRange.to)).toHaveLength(30);

    expect(() => resolveUtcDateRange("2026-12-30", "2026-12-29", nowMs)).toThrow(ValidationError);
    expect(() => resolveUtcDateRange("2025-12-01", "2026-12-29", nowMs)).toThrow(ValidationError);
  });

  it("fills zero-click days across the requested range", async () => {
    const service = createAnalyticsService({
      repository: createStubAnalyticsRepo(),
      settingsService: STUB_SETTINGS,
      publicBaseUrl: "https://go.example.com",
      visitorTracking: true,
      now: () => nowMs,
    });

    const series = await service.getTimeseries("2026-12-27", "2026-12-29");
    expect(series.points).toEqual([
      { date: "2026-12-27", clicks: 5 },
      { date: "2026-12-28", clicks: 0 },
      { date: "2026-12-29", clicks: 12 },
    ]);
  });

  it("returns uniqueVisitors as null when tracking is off or range predates retention", async () => {
    const trackingDisabled = createAnalyticsService({
      repository: createStubAnalyticsRepo(),
      settingsService: STUB_SETTINGS,
      publicBaseUrl: "https://go.example.com",
      visitorTracking: false,
      now: () => nowMs,
    });

    expect(
      (await trackingDisabled.getSummary("2026-12-20", "2026-12-29")).uniqueVisitors,
    ).toBeNull();

    const trackingEnabled = createAnalyticsService({
      repository: createStubAnalyticsRepo(),
      settingsService: STUB_SETTINGS,
      publicBaseUrl: "https://go.example.com",
      visitorTracking: true,
      now: () => nowMs,
    });

    // Retention is 30 days (cutoff 2026-11-30); querying from 2026-11-01 must return null.
    expect(
      (await trackingEnabled.getSummary("2026-11-01", "2026-12-29")).uniqueVisitors,
    ).toBeNull();
    expect((await trackingEnabled.getSummary("2026-12-01", "2026-12-29")).uniqueVisitors).toBe(19);
  });
});
