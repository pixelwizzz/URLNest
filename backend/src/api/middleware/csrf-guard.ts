/**
 * CSRF guard enforcing both matching `Origin` and valid `X-CSRF-Token` on authenticated mutations.
 */

import type { FastifyRequest } from "fastify";
import { UnauthenticatedError } from "@urlnest/shared";
import type { AuthService } from "../../modules/auth/index.js";
import { assertMatchingOrigin } from "./origin-guard.js";

/** Header carrying the session-bound CSRF token on state-changing requests. */
export const CSRF_HEADER_NAME = "x-csrf-token";

/** Creates a Fastify preHandler hook verifying Origin and `X-CSRF-Token` for the current session. */
export function createCsrfGuard(authService: AuthService, publicBaseUrl: string) {
  const expectedOrigin = new URL(publicBaseUrl).origin;

  return function csrfGuard(
    request: FastifyRequest,
    _reply: unknown,
    done: (err?: Error) => void,
  ): void {
    try {
      assertMatchingOrigin(request.headers.origin, expectedOrigin);

      if (!request.authSession) {
        throw new UnauthenticatedError();
      }

      const rawHeader = request.headers[CSRF_HEADER_NAME];
      const providedToken = Array.isArray(rawHeader) ? undefined : rawHeader;
      authService.verifyCsrfToken(request.authSession.csrfToken, providedToken);
      done();
    } catch (error: unknown) {
      done(error instanceof Error ? error : new UnauthenticatedError());
    }
  };
}
