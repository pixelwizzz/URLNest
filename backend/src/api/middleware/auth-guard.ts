/**
 * Session authentication guard extracting and verifying the `urlnest_session` cookie.
 */

import type { FastifyRequest } from "fastify";
import { UnauthenticatedError } from "@urlnest/shared";
import type { AuthenticatedSession, AuthService } from "../../modules/auth/index.js";

/** Cookie name used for storing the opaque administrator session token. */
export const SESSION_COOKIE_NAME = "urlnest_session";

declare module "fastify" {
  /** Fastify request augmentation carrying the verified session context. */
  interface FastifyRequest {
    /** Authenticated administrator session attached by `authGuard`. */
    authSession?: AuthenticatedSession;
  }
}

/** Creates a Fastify preHandler hook requiring a valid, non-expired administrator session. */
export function createAuthGuard(authService: AuthService) {
  return async function authGuard(request: FastifyRequest): Promise<void> {
    const rawToken = request.cookies[SESSION_COOKIE_NAME];
    if (!rawToken) {
      throw new UnauthenticatedError();
    }

    request.authSession = await authService.authenticateSession(rawToken);
  };
}
