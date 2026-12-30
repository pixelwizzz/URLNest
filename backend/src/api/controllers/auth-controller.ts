/**
 * Controller handling administrator login, logout, session inspection, and password changes.
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import {
  ChangePasswordRequestSchema,
  LoginRequestSchema,
  RateLimitedError,
  UnauthenticatedError,
} from "@urlnest/shared";
import type { AuthService, RateLimiter } from "../../modules/auth/index.js";
import { SESSION_COOKIE_NAME } from "../middleware/auth-guard.js";
import { parseRequestPayload } from "../middleware/validation.js";

/** Dependencies injected into the authentication controller. */
export interface AuthControllerDeps {
  readonly authService: AuthService;
  readonly rateLimiter: RateLimiter;
  readonly cookieSecure: boolean;
}

/** Creates route handlers for `/api/v1/auth/*` endpoints. */
export function createAuthController(deps: AuthControllerDeps) {
  const { authService, rateLimiter, cookieSecure } = deps;

  /** Shared cookie options applied when setting or clearing the session cookie. */
  const baseCookieOptions = {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: cookieSecure,
  };

  return {
    /** Authenticates credentials and sets the `HttpOnly` session cookie. */
    login: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      // Record attempt before verifying credentials to enforce brute-force protection.
      const limit = rateLimiter.consume(`login:${request.ip}`);
      if (!limit.allowed) {
        request.log.warn({ event: "auth.login_rate_limited" }, "Login rate limit exceeded");
        throw new RateLimitedError(limit.retryAfterSeconds);
      }

      const input = parseRequestPayload(LoginRequestSchema, request.body);

      try {
        const result = await authService.login(input);
        reply.setCookie(SESSION_COOKIE_NAME, result.sessionToken, {
          ...baseCookieOptions,
          expires: result.expiresAt,
        });
        return reply.code(200).send(result.response);
      } catch (error: unknown) {
        request.log.warn({ event: "auth.login_failed" }, "Administrator login failed");
        throw error;
      }
    },

    /** Revokes the current session and clears the session cookie. */
    logout: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      if (!request.authSession) {
        throw new UnauthenticatedError();
      }

      await authService.logout(request.authSession.tokenHash);
      reply.clearCookie(SESSION_COOKIE_NAME, baseCookieOptions);
      return reply.code(204).send();
    },

    /** Returns the currently authenticated administrator and CSRF token. */
    me: (request: FastifyRequest, reply: FastifyReply): FastifyReply => {
      if (!request.authSession) {
        throw new UnauthenticatedError();
      }

      return reply.code(200).send({
        user: request.authSession.user,
        csrfToken: request.authSession.csrfToken,
      });
    },

    /** Verifies current password, updates hash, and revokes all sessions. */
    changePassword: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      if (!request.authSession) {
        throw new UnauthenticatedError();
      }

      const input = parseRequestPayload(ChangePasswordRequestSchema, request.body);
      await authService.changePassword(request.authSession.userId, input);
      reply.clearCookie(SESSION_COOKIE_NAME, baseCookieOptions);
      return reply.code(204).send();
    },
  };
}
