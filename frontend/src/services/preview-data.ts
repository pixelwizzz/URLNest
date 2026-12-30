/**
 * Deterministic, interactive preview telemetry store for unauthenticated `/` visitors.
 * Clearly labeled in the UI as synthetic demonstration data while enabling live
 * filtering, chart inspection, link creation simulation, and route trace previews.
 */

import type {
  AnalyticsBreakdownResponse,
  AnalyticsDimension,
  AnalyticsRecentResponse,
  AnalyticsSummaryResponse,
  AnalyticsTimeseriesResponse,
  AnalyticsTopUrlsResponse,
  CreateUrlRequest,
  ListUrlsQuery,
  ListUrlsResponse,
  ReadyHealthResponse,
  UpdateUrlRequest,
  UpdateUrlResponse,
  UrlObject,
} from "@urlnest/shared";

const BASE62_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Encodes a numeric ID into URLNest's Base62 short-code format. */
function encodeBase62(num: number): string {
  if (num === 0) return "0";
  let value = num;
  let result = "";
  while (value > 0) {
    result = (BASE62_ALPHABET[value % 62] ?? "0") + result;
    value = Math.floor(value / 62);
  }
  return result;
}

/** Builds an ISO UTC timestamp offset by `daysAgo` days and `hoursOffset` hours. */
function isoDaysAgo(daysAgo: number, hoursOffset = 10): string {
  const date = new Date();
  date.setUTCHours(hoursOffset, 24, 0, 0);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString();
}

const initialPreviewLinks: UrlObject[] = [
  {
    id: "100042",
    shortCode: "Q1A",
    shortUrl: `${typeof window !== "undefined" ? window.location.origin : "https://go.urlnest.dev"}/Q1A`,
    originalUrl: "https://engineering.example.com/posts/redis-streams-backpressure",
    isCustom: false,
    status: "active",
    expiresAt: null,
    createdAt: isoDaysAgo(26, 9),
    totalClicks: 4812,
  },
  {
    id: "100041",
    shortCode: "release-notes",
    shortUrl: `${typeof window !== "undefined" ? window.location.origin : "https://go.urlnest.dev"}/release-notes`,
    originalUrl: "https://github.com/example/urlnest/releases/tag/v1.0.0",
    isCustom: true,
    status: "active",
    expiresAt: null,
    createdAt: isoDaysAgo(21, 14),
    totalClicks: 3190,
  },
  {
    id: "100039",
    shortCode: "bench-k6",
    shortUrl: `${typeof window !== "undefined" ? window.location.origin : "https://go.urlnest.dev"}/bench-k6`,
    originalUrl: "https://grafana.example.com/d/redirect-latency-p99",
    isCustom: true,
    status: "active",
    expiresAt: null,
    createdAt: isoDaysAgo(16, 11),
    totalClicks: 2245,
  },
  {
    id: "100036",
    shortCode: "Q0w",
    shortUrl: `${typeof window !== "undefined" ? window.location.origin : "https://go.urlnest.dev"}/Q0w`,
    originalUrl: "https://postgres.example.com/docs/on-conflict-idempotency",
    isCustom: false,
    status: "active",
    expiresAt: null,
    createdAt: isoDaysAgo(11, 16),
    totalClicks: 1418,
  },
  {
    id: "100033",
    shortCode: "beta-invite",
    shortUrl: `${typeof window !== "undefined" ? window.location.origin : "https://go.urlnest.dev"}/beta-invite`,
    originalUrl: "https://portal.example.com/onboarding/self-hosted",
    isCustom: true,
    status: "expired",
    expiresAt: isoDaysAgo(2, 0),
    createdAt: isoDaysAgo(35, 8),
    totalClicks: 684,
  },
  {
    id: "100028",
    shortCode: "Q0o",
    shortUrl: `${typeof window !== "undefined" ? window.location.origin : "https://go.urlnest.dev"}/Q0o`,
    originalUrl: "https://legacy.example.com/v0-deprecation",
    isCustom: false,
    status: "inactive",
    expiresAt: null,
    createdAt: isoDaysAgo(48, 12),
    totalClicks: 131,
  },
];

let previewLinksStore: UrlObject[] = [...initialPreviewLinks];
let nextPreviewSeq = 100043;

/** Computes deterministic daily click series across `[from, to]`. */
export function getPreviewTimeseries(
  from: string,
  to: string,
  urlId?: string,
): AnalyticsTimeseriesResponse {
  const startMs = Date.parse(`${from}T00:00:00.000Z`);
  const endMs = Date.parse(`${to}T00:00:00.000Z`);
  const dayMs = 24 * 60 * 60 * 1000;
  const count = Math.max(1, Math.min(366, Math.round((endMs - startMs) / dayMs) + 1));

  const targetLink = urlId ? previewLinksStore.find((u) => u.id === urlId) : undefined;
  const scale = targetLink ? Math.max(0.08, targetLink.totalClicks / 12480) : 1;

  const points = Array.from({ length: count }, (_, idx) => {
    const date = new Date(startMs + idx * dayMs).toISOString().slice(0, 10);
    const wave =
      Math.sin((idx + 2) * 0.42) * 115 + Math.cos(idx * 0.19) * 78 + (idx % 7 === 4 ? 140 : 0);
    const base = Math.max(42, Math.round((310 + wave) * scale));
    return { date, clicks: base };
  });

  return { points };
}

/** Returns preview summary metrics aligned to the selected date window. */
export function getPreviewSummary(from: string, to: string): AnalyticsSummaryResponse {
  const series = getPreviewTimeseries(from, to);
  const totalClicks = series.points.reduce((sum, p) => sum + p.clicks, 0);
  return {
    totalUrls: previewLinksStore.length,
    totalClicks,
    uniqueVisitors: Math.round(totalClicks * 0.31),
    uniqueIsEstimate: true,
  };
}

/** Returns preview breakdown rows for the requested analytics dimension. */
export function getPreviewBreakdown(
  dimension: AnalyticsDimension,
  from: string,
  to: string,
  urlId?: string,
): AnalyticsBreakdownResponse {
  const series = getPreviewTimeseries(from, to, urlId);
  const total = Math.max(
    100,
    series.points.reduce((s, p) => s + p.clicks, 0),
  );

  const weights: Record<AnalyticsDimension, Array<{ value: string; ratio: number }>> = {
    device: [
      { value: "desktop", ratio: 0.61 },
      { value: "mobile", ratio: 0.31 },
      { value: "tablet", ratio: 0.06 },
      { value: "other", ratio: 0.02 },
    ],
    browser: [
      { value: "Chrome", ratio: 0.49 },
      { value: "Firefox", ratio: 0.21 },
      { value: "Safari", ratio: 0.17 },
      { value: "Edge", ratio: 0.09 },
      { value: "curl / CLI", ratio: 0.04 },
    ],
    referrer: [
      { value: "github.com", ratio: 0.36 },
      { value: "direct", ratio: 0.28 },
      { value: "news.ycombinator.com", ratio: 0.19 },
      { value: "lobste.rs", ratio: 0.11 },
      { value: "docs.urlnest.dev", ratio: 0.06 },
    ],
    country: [
      { value: "DE", ratio: 0.26 },
      { value: "US", ratio: 0.24 },
      { value: "IN", ratio: 0.19 },
      { value: "GB", ratio: 0.14 },
      { value: "JP", ratio: 0.1 },
      { value: "CA", ratio: 0.07 },
    ],
  };

  return {
    items: weights[dimension].map((entry) => ({
      value: entry.value,
      clicks: Math.max(1, Math.round(total * entry.ratio)),
    })),
  };
}

/** Returns top links sorted by range clicks for preview mode. */
export function getPreviewTopUrls(from: string, to: string, limit = 6): AnalyticsTopUrlsResponse {
  const startMs = Date.parse(`${from}T00:00:00.000Z`);
  const endMs = Date.parse(`${to}T00:00:00.000Z`);
  const days = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
  const ratio = Math.min(1, days / 30);

  return {
    items: previewLinksStore
      .slice()
      .sort((a, b) => b.totalClicks - a.totalClicks)
      .slice(0, limit)
      .map((url) => ({
        url,
        clicks: Math.max(1, Math.round(url.totalClicks * ratio)),
      })),
  };
}

/** Returns recent non-bot click events for preview mode. */
export function getPreviewRecent(limit = 6): AnalyticsRecentResponse {
  const now = Date.now();
  const events: AnalyticsRecentResponse["items"] = [
    {
      shortCode: "Q1A",
      clickedAt: new Date(now - 42_000).toISOString(),
      country: "DE",
      device: "desktop",
    },
    {
      shortCode: "release-notes",
      clickedAt: new Date(now - 138_000).toISOString(),
      country: "US",
      device: "mobile",
    },
    {
      shortCode: "bench-k6",
      clickedAt: new Date(now - 295_000).toISOString(),
      country: "IN",
      device: "desktop",
    },
    {
      shortCode: "Q1A",
      clickedAt: new Date(now - 510_000).toISOString(),
      country: "GB",
      device: "desktop",
    },
    {
      shortCode: "Q0w",
      clickedAt: new Date(now - 840_000).toISOString(),
      country: "JP",
      device: "tablet",
    },
    {
      shortCode: "release-notes",
      clickedAt: new Date(now - 1_220_000).toISOString(),
      country: "CA",
      device: "desktop",
    },
  ];
  return { items: events.slice(0, limit) };
}

/** Filters and sorts preview URLs to mirror `/api/v1/urls`. */
export function listPreviewUrls(query: Partial<ListUrlsQuery>): ListUrlsResponse {
  const term = query.search?.trim().toLowerCase() ?? "";
  let filtered = previewLinksStore.filter((item) => {
    if (query.status && item.status !== query.status) return false;
    if (term) {
      return (
        item.shortCode.toLowerCase().includes(term) || item.originalUrl.toLowerCase().includes(term)
      );
    }
    return true;
  });

  const sortField = query.sort ?? "createdAt";
  const order = query.order ?? "desc";
  filtered = filtered.slice().sort((a, b) => {
    const delta =
      sortField === "totalClicks"
        ? a.totalClicks - b.totalClicks
        : Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return order === "asc" ? delta : -delta;
  });

  return {
    items: filtered.slice(0, query.limit ?? 25),
    nextCursor: null,
  };
}

/** Finds a preview URL by ID. */
export function getPreviewUrl(id: string): UrlObject | undefined {
  return previewLinksStore.find((u) => u.id === id);
}

/** Creates a sandboxed preview short link in memory for unauthenticated exploration. */
export function createPreviewUrl(payload: CreateUrlRequest): UrlObject {
  const idNum = nextPreviewSeq++;
  const shortCode = payload.alias?.trim() || encodeBase62(idNum);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://go.urlnest.dev";
  const created: UrlObject = {
    id: String(idNum),
    shortCode,
    shortUrl: `${origin}/${shortCode}`,
    originalUrl: payload.originalUrl,
    isCustom: Boolean(payload.alias?.trim()),
    status: "active",
    expiresAt: payload.expiresAt ?? null,
    createdAt: new Date().toISOString(),
    totalClicks: 0,
  };
  previewLinksStore = [created, ...previewLinksStore];
  return created;
}

/** Updates a preview URL in memory. */
export function updatePreviewUrl(id: string, payload: UpdateUrlRequest): UpdateUrlResponse {
  const existing = previewLinksStore.find((u) => u.id === id);
  if (!existing) {
    throw new Error("Preview link not found.");
  }
  const nextStatus =
    payload.isActive === false
      ? "inactive"
      : payload.expiresAt && Date.parse(payload.expiresAt) <= Date.now()
        ? "expired"
        : "active";
  const updated: UrlObject = {
    ...existing,
    originalUrl: payload.originalUrl ?? existing.originalUrl,
    expiresAt: payload.expiresAt !== undefined ? payload.expiresAt : existing.expiresAt,
    status: nextStatus,
  };
  previewLinksStore = previewLinksStore.map((item) => (item.id === id ? updated : item));
  return updated;
}

/** Deletes a preview URL from the in-memory sandbox list. */
export function deletePreviewUrl(id: string): void {
  previewLinksStore = previewLinksStore.filter((item) => item.id !== id);
}

/** Fallback readiness snapshot when running the UI without an attached backend. */
export function getPreviewHealth(): ReadyHealthResponse {
  return {
    status: "ok",
    timestamp: new Date().toISOString(),
    checks: {
      database: { status: "ok", latencyMs: 3 },
      redis: { status: "ok", latencyMs: 1 },
      worker: { status: "ok" },
    },
  };
}
