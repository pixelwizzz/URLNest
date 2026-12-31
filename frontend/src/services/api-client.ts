/**
 * Typed HTTP API client wrapping `/api/v1` and `/health/ready`.
 * Attaches cookies and in-memory CSRF tokens automatically on state-changing calls.
 */

import {
  ApiErrorBodySchema,
  ReadyHealthResponseSchema,
  type AnalyticsBreakdownResponse,
  type AnalyticsDimension,
  type AnalyticsRecentResponse,
  type AnalyticsSummaryResponse,
  type AnalyticsTimeseriesResponse,
  type AnalyticsTopUrlsResponse,
  type AppSettingsResponse,
  type AuthSessionResponse,
  type ChangePasswordRequest,
  type CreateUrlRequest,
  type ListUrlsQuery,
  type ListUrlsResponse,
  type LoginRequest,
  type ReadyHealthResponse,
  type SetupRequest,
  type SetupResponse,
  type SetupStatusResponse,
  type UpdateSettingsRequest,
  type UpdateUrlRequest,
  type UpdateUrlResponse,
  type UrlObject,
} from "@urlnest/shared";

/** Error thrown when an API endpoint returns a non-2xx JSON error envelope. */
export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: Array<{ field: string; issue: string }> | undefined;
  public readonly retryAfterSeconds: number | undefined;

  /** Creates a structured API error preserving server code and field validation details. */
  public constructor(options: {
    status: number;
    code: string;
    message: string;
    details?: Array<{ field: string; issue: string }>;
    retryAfterSeconds?: number;
  }) {
    super(options.message);
    this.name = "ApiClientError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

/** In-memory CSRF token holder updated on login and `/auth/me`. */
let activeCsrfToken: string | undefined;

/** Updates the active CSRF token held in memory for mutating API requests. */
export function setActiveCsrfToken(token: string | undefined): void {
  activeCsrfToken = token;
}

/** Sends a JSON request to URLNest's API and parses errors uniformly. */
async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);

  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (method !== "GET" && method !== "HEAD" && activeCsrfToken) {
    headers.set("X-CSRF-Token", activeCsrfToken);
  }

  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsedBody: unknown = undefined;
  if (text.length > 0) {
    try {
      parsedBody = JSON.parse(text);
    } catch {
      parsedBody = undefined;
    }
  }

  if (!response.ok) {
    const retryHeader = response.headers.get("Retry-After");
    const retryAfterSeconds = retryHeader ? Number.parseInt(retryHeader, 10) : undefined;
    const errorParsed = ApiErrorBodySchema.safeParse(parsedBody);
    if (errorParsed.success) {
      throw new ApiClientError({
        status: response.status,
        code: errorParsed.data.error.code,
        message: errorParsed.data.error.message,
        ...(errorParsed.data.error.details ? { details: errorParsed.data.error.details } : {}),
        ...(retryAfterSeconds !== undefined && Number.isFinite(retryAfterSeconds)
          ? { retryAfterSeconds }
          : {}),
      });
    }
    throw new ApiClientError({
      status: response.status,
      code: "INTERNAL_ERROR",
      message: `Request failed with status ${response.status}.`,
    });
  }

  return parsedBody as T;
}

/** Builds a query string from defined parameter entries. */
function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      search.set(key, String(value));
    }
  }
  const encoded = search.toString();
  return encoded.length > 0 ? `?${encoded}` : "";
}

/** Typed API methods covering health, setup, auth, URLs, analytics, and settings. */
export const api = {
  getReadyHealth: async (): Promise<ReadyHealthResponse> => {
    const response = await fetch("/health/ready", { credentials: "include" });
    const text = await response.text();
    if (text.length > 0) {
      const parsedJson: unknown = JSON.parse(text);
      const parsedHealth = ReadyHealthResponseSchema.safeParse(parsedJson);
      if (parsedHealth.success) {
        return parsedHealth.data;
      }
    }
    throw new ApiClientError({
      status: response.status,
      code: "HEALTH_UNAVAILABLE",
      message: `Health probe failed with status ${response.status}.`,
    });
  },
  getSetupStatus: () => requestJson<SetupStatusResponse>("/api/v1/setup"),
  completeSetup: (payload: SetupRequest) =>
    requestJson<SetupResponse>("/api/v1/setup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload: LoginRequest) =>
    requestJson<AuthSessionResponse>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () =>
    requestJson<void>("/api/v1/auth/logout", {
      method: "POST",
    }),
  me: () => requestJson<AuthSessionResponse>("/api/v1/auth/me"),
  changePassword: (payload: ChangePasswordRequest) =>
    requestJson<void>("/api/v1/auth/password", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  listUrls: (query: Partial<ListUrlsQuery> = {}) =>
    requestJson<ListUrlsResponse>(
      `/api/v1/urls${buildQuery({
        search: query.search,
        status: query.status,
        sort: query.sort,
        order: query.order,
        cursor: query.cursor,
        limit: query.limit,
      })}`,
    ),
  getUrl: (id: string) => requestJson<UrlObject>(`/api/v1/urls/${id}`),
  createUrl: (payload: CreateUrlRequest) =>
    requestJson<UrlObject>("/api/v1/urls", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateUrl: (id: string, payload: UpdateUrlRequest) =>
    requestJson<UpdateUrlResponse>(`/api/v1/urls/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteUrl: (id: string) =>
    requestJson<void>(`/api/v1/urls/${id}`, {
      method: "DELETE",
    }),

  getSummary: (from?: string, to?: string) =>
    requestJson<AnalyticsSummaryResponse>(`/api/v1/analytics/summary${buildQuery({ from, to })}`),
  getTimeseries: (from?: string, to?: string, urlId?: string) =>
    requestJson<AnalyticsTimeseriesResponse>(
      `/api/v1/analytics/timeseries${buildQuery({ from, to, urlId })}`,
    ),
  getBreakdown: (dimension: AnalyticsDimension, from?: string, to?: string, urlId?: string) =>
    requestJson<AnalyticsBreakdownResponse>(
      `/api/v1/analytics/breakdown${buildQuery({ dimension, from, to, urlId })}`,
    ),
  getTopUrls: (from?: string, to?: string, limit = 8) =>
    requestJson<AnalyticsTopUrlsResponse>(
      `/api/v1/analytics/top-urls${buildQuery({ from, to, limit })}`,
    ),
  getRecent: (from?: string, to?: string, limit = 10) =>
    requestJson<AnalyticsRecentResponse>(
      `/api/v1/analytics/recent${buildQuery({ from, to, limit })}`,
    ),

  getSettings: () => requestJson<AppSettingsResponse>("/api/v1/settings"),
  updateSettings: (payload: UpdateSettingsRequest) =>
    requestJson<AppSettingsResponse>("/api/v1/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
