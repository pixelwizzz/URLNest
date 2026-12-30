/**
 * Route definitions for administrator authentication (`/api/v1/auth/*`).
 */

import type { FastifyInstance } from "fastify";
import type { AuthService, RateLimiter } from "../../modules/auth/index.js";
import { createAuthController } from "../controllers/auth-controller.js";
import { createAuthGuard } from "../middleware/auth-guard.js";
import { createCsrfGuard } from "../middleware/csrf-guard.js";
import { createOriginGuard } from "../middleware/origin-guard.js";

/** Options required to register authentication routes. */
export interface AuthRoutesOptions {
  readonly authService: AuthService;
  readonly rateLimiter: RateLimiter;
  readonly publicBaseUrl: string;
  readonly cookieSecure: boolean;
}

/** Registers `/api/v1/auth/*` endpoints with Origin, session, and CSRF guards. */
export function registerAuthRoutes(app: FastifyInstance, options: AuthRoutesOptions): void {
  const controller = createAuthController({
    authService: options.authService,
    rateLimiter: options.rateLimiter,
    cookieSecure: options.cookieSecure,
  });
  const originGuard = createOriginGuard(options.publicBaseUrl);
  const authGuard = createAuthGuard(options.authService);
  const csrfGuard = createCsrfGuard(options.authService, options.publicBaseUrl);

  app.post("/api/v1/auth/login", { preHandler: [originGuard] }, controller.login);
  app.post("/api/v1/auth/logout", { preHandler: [authGuard, csrfGuard] }, controller.logout);
  app.get("/api/v1/auth/me", { preHandler: [authGuard] }, controller.me);
  app.put(
    "/api/v1/auth/password",
    { preHandler: [authGuard, csrfGuard] },
    controller.changePassword,
  );
}
