/**
 * Route definitions for initial setup (`/api/v1/setup`).
 */

import type { FastifyInstance } from "fastify";
import type { AuthService, RateLimiter } from "../../modules/auth/index.js";
import { createSetupController } from "../controllers/setup-controller.js";
import { createOriginGuard } from "../middleware/origin-guard.js";

/** Options required to register setup routes. */
export interface SetupRoutesOptions {
  readonly authService: AuthService;
  readonly rateLimiter: RateLimiter;
  readonly publicBaseUrl: string;
}

/** Registers `/api/v1/setup` endpoints on the Fastify instance. */
export function registerSetupRoutes(app: FastifyInstance, options: SetupRoutesOptions): void {
  const controller = createSetupController({
    authService: options.authService,
    rateLimiter: options.rateLimiter,
  });
  const originGuard = createOriginGuard(options.publicBaseUrl);

  app.get("/api/v1/setup", controller.getStatus);
  app.post("/api/v1/setup", { preHandler: [originGuard] }, controller.completeSetup);
}
