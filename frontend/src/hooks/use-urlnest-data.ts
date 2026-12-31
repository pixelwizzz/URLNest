/**
 * TanStack Query hooks for health readiness, URL CRUD, analytics, and settings.
 * Seamlessly serves live `/api/v1` responses when authenticated and falls back
 * to the clearly-labeled preview dataset when browsing `/` without a session.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AnalyticsDimension,
  CreateUrlRequest,
  ListUrlsQuery,
  UpdateSettingsRequest,
  UpdateUrlRequest,
} from "@urlnest/shared";
import { api } from "../services/api-client.js";
import {
  createPreviewUrl,
  deletePreviewUrl,
  getPreviewBreakdown,
  getPreviewHealth,
  getPreviewRecent,
  getPreviewSummary,
  getPreviewTimeseries,
  getPreviewTopUrls,
  getPreviewUrl,
  listPreviewUrls,
  updatePreviewUrl,
} from "../services/preview-data.js";
import { useAuthSession } from "./use-auth.js";

/** Computes inclusive UTC `from` and `to` calendar dates for `days` trailing days. */
export function getTrailingUtcRange(days: number): { from: string; to: string } {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const start = new Date(Date.parse(`${to}T00:00:00.000Z`) - (days - 1) * 24 * 60 * 60 * 1000);
  return {
    from: start.toISOString().slice(0, 10),
    to,
  };
}

/** Health query result distinguishing live probe data from offline preview mode. */
export interface HealthReadyResult {
  readonly health: ReturnType<typeof getPreviewHealth>;
  readonly isPreviewFallback: boolean;
}

/**
 * Polls `/health/ready` for database, Redis, and worker status.
 * Preserves real `503` degraded/unavailable checks when the backend responds,
 * and falls back to synthetic preview health only when unauthenticated with no backend.
 */
export function useHealthReady() {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery<HealthReadyResult>({
    queryKey: ["health", "ready", isAuthenticated ? "live" : "anon"],
    queryFn: async () => {
      try {
        const health = await api.getReadyHealth();
        return { health, isPreviewFallback: false };
      } catch (error: unknown) {
        if (!isAuthenticated) {
          return { health: getPreviewHealth(), isPreviewFallback: true };
        }
        throw error;
      }
    },
    refetchInterval: (query) => (query.state.data?.isPreviewFallback ? false : 30_000),
    retry: false,
  });
}

/** Lists managed short URLs (live when authenticated, preview otherwise). */
export function useUrlsList(
  query: Partial<ListUrlsQuery>,
  options?: { readonly enabled?: boolean },
) {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery({
    queryKey: ["urls", "list", isAuthenticated ? "live" : "preview", query],
    queryFn: async () => {
      if (!isAuthenticated) {
        return listPreviewUrls(query);
      }
      return api.listUrls(query);
    },
    enabled: options?.enabled ?? true,
  });
}

/** Loads a single URL record by ID (live when authenticated, preview otherwise). */
export function useUrlDetail(id: string | undefined) {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery({
    queryKey: ["urls", "detail", isAuthenticated ? "live" : "preview", id],
    queryFn: async () => {
      if (!isAuthenticated) {
        const found = id ? getPreviewUrl(id) : undefined;
        if (!found) throw new Error("Preview URL not found.");
        return found;
      }
      return api.getUrl(id ?? "");
    },
    enabled: Boolean(id),
  });
}

/** Creates a short URL (live API when authenticated, sandbox simulation otherwise). */
export function useCreateUrlMutation() {
  const queryClient = useQueryClient();
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useMutation({
    mutationFn: async (payload: CreateUrlRequest) => {
      if (!isAuthenticated) {
        return createPreviewUrl(payload);
      }
      return api.createUrl(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["urls"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

/** Updates a short URL (live API when authenticated, sandbox simulation otherwise). */
export function useUpdateUrlMutation(id: string) {
  const queryClient = useQueryClient();
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useMutation({
    mutationFn: async (payload: UpdateUrlRequest) => {
      if (!isAuthenticated) {
        return updatePreviewUrl(id, payload);
      }
      return api.updateUrl(id, payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["urls"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

/** Soft-deletes a short URL (live API when authenticated, sandbox simulation otherwise). */
export function useDeleteUrlMutation() {
  const queryClient = useQueryClient();
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useMutation({
    mutationFn: async (id: string) => {
      if (!isAuthenticated) {
        deletePreviewUrl(id);
        return;
      }
      return api.deleteUrl(id);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["urls"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

/** Loads summary metrics (`totalUrls`, `totalClicks`, `uniqueVisitors`). */
export function useAnalyticsSummary(from: string, to: string) {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery({
    queryKey: ["analytics", "summary", isAuthenticated ? "live" : "preview", from, to],
    queryFn: async () => {
      if (!isAuthenticated) {
        return getPreviewSummary(from, to);
      }
      return api.getSummary(from, to);
    },
  });
}

/** Loads zero-filled UTC daily timeseries data globally or for a single URL. */
export function useAnalyticsTimeseries(from: string, to: string, urlId?: string) {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery({
    queryKey: [
      "analytics",
      "timeseries",
      isAuthenticated ? "live" : "preview",
      from,
      to,
      urlId ?? "all",
    ],
    queryFn: async () => {
      if (!isAuthenticated) {
        return getPreviewTimeseries(from, to, urlId);
      }
      return api.getTimeseries(from, to, urlId);
    },
  });
}

/** Loads breakdown metrics for a dimension (`country`, `device`, `browser`, `referrer`). */
export function useAnalyticsBreakdown(
  dimension: AnalyticsDimension,
  from: string,
  to: string,
  urlId?: string,
) {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery({
    queryKey: [
      "analytics",
      "breakdown",
      isAuthenticated ? "live" : "preview",
      dimension,
      from,
      to,
      urlId ?? "all",
    ],
    queryFn: async () => {
      if (!isAuthenticated) {
        return getPreviewBreakdown(dimension, from, to, urlId);
      }
      return api.getBreakdown(dimension, from, to, urlId);
    },
  });
}

/** Loads top-performing non-deleted URLs for the range. */
export function useAnalyticsTopUrls(from: string, to: string, limit = 8) {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery({
    queryKey: ["analytics", "top-urls", isAuthenticated ? "live" : "preview", from, to, limit],
    queryFn: async () => {
      if (!isAuthenticated) {
        return getPreviewTopUrls(from, to, limit);
      }
      return api.getTopUrls(from, to, limit);
    },
  });
}

/** Loads recent non-bot click activity for the range. */
export function useAnalyticsRecent(from: string, to: string, limit = 8) {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery({
    queryKey: ["analytics", "recent", isAuthenticated ? "live" : "preview", from, to, limit],
    queryFn: async () => {
      if (!isAuthenticated) {
        return getPreviewRecent(limit);
      }
      return api.getRecent(from, to, limit);
    },
  });
}

/** Loads application retention settings when signed in. */
export function useSettings() {
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data);

  return useQuery({
    queryKey: ["settings"],
    queryFn: () => api.getSettings(),
    enabled: isAuthenticated,
  });
}

/** Updates retention settings and invalidates settings + summary caches. */
export function useUpdateSettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateSettingsRequest) => api.updateSettings(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings"], updated);
      void queryClient.invalidateQueries({ queryKey: ["analytics", "summary"] });
    },
  });
}
