/**
 * Authentication and initial setup hooks backed by TanStack Query.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChangePasswordRequest, LoginRequest, SetupRequest } from "@urlnest/shared";
import { api, ApiClientError, setActiveCsrfToken } from "../services/api-client.js";

/** Queries whether the singleton administrator account has been created. */
export function useSetupStatus() {
  return useQuery({
    queryKey: ["setup", "status"],
    queryFn: async () => {
      try {
        return await api.getSetupStatus();
      } catch {
        return null;
      }
    },
    staleTime: 30_000,
    retry: false,
  });
}

/** Queries the active administrator session, returning null when unauthenticated or offline. */
export function useAuthSession() {
  return useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      try {
        const session = await api.me();
        setActiveCsrfToken(session.csrfToken);
        return session;
      } catch (error: unknown) {
        if (error instanceof ApiClientError && (error.status === 401 || error.status >= 500)) {
          setActiveCsrfToken(undefined);
          return null;
        }
        setActiveCsrfToken(undefined);
        return null;
      }
    },
    retry: false,
    staleTime: 60_000,
  });
}

/** Completes initial administrator setup using `SETUP_TOKEN`. */
export function useSetupMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SetupRequest) => api.completeSetup(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["setup", "status"] });
    },
  });
}

/** Signs the administrator in and caches the session + CSRF token. */
export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: LoginRequest) => api.login(payload),
    onSuccess: (session) => {
      setActiveCsrfToken(session.csrfToken);
      queryClient.setQueryData(["auth", "me"], session);
    },
  });
}

/** Signs the administrator out and clears cached session/dashboard queries. */
export function useLogoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.logout(),
    onSuccess: () => {
      setActiveCsrfToken(undefined);
      queryClient.setQueryData(["auth", "me"], null);
      void queryClient.removeQueries({ queryKey: ["urls"] });
      void queryClient.removeQueries({ queryKey: ["analytics"] });
      void queryClient.removeQueries({ queryKey: ["settings"] });
    },
  });
}

/** Changes administrator password and clears all cached session state. */
export function useChangePasswordMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ChangePasswordRequest) => api.changePassword(payload),
    onSuccess: () => {
      setActiveCsrfToken(undefined);
      queryClient.setQueryData(["auth", "me"], null);
    },
  });
}
