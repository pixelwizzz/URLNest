/**
 * Route definitions for authenticated URL management (`/api/v1/urls`).
 */

import type { FastifyInstance } from "fastify";
import type { AuthService, RateLimiter } from "../../modules/auth/index.js";
import type { UrlService } from "../../modules/urls/index.js";
import { createUrlController } from "../controllers/url-controller.js";
import { createAuthGuard } from "../middleware/auth-guard.js";
import { createCsrfGuard } from "../middleware/csrf-guard.js";

/** Options required to register URL management routes. */
export interface UrlRoutesOptions {
  readonly urlService: UrlService;
  readonly authService: AuthService;
  readonly createRateLimiter: RateLimiter;
  readonly publicBaseUrl: string;
}

/** Registers `/api/v1/urls` CRUD endpoints behind session and CSRF guards. */
export function registerUrlRoutes(app: FastifyInstance, options: UrlRoutesOptions): void {
  const controller = createUrlController({
    urlService: options.urlService,
    createRateLimiter: options.createRateLimiter,
  });
  const authGuard = createAuthGuard(options.authService);
  const csrfGuard = createCsrfGuard(options.authService, options.publicBaseUrl);

  app.post("/api/v1/urls", { preHandler: [authGuard, csrfGuard] }, controller.create);
  app.get("/api/v1/urls", { preHandler: [authGuard] }, controller.list);
  app.get("/api/v1/urls/:id", { preHandler: [authGuard] }, controller.getById);
  app.patch("/api/v1/urls/:id", { preHandler: [authGuard, csrfGuard] }, controller.update);
  app.delete("/api/v1/urls/:id", { preHandler: [authGuard, csrfGuard] }, controller.remove);
}
