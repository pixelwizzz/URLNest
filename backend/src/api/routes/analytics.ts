/**
 * Route definitions for authenticated analytics endpoints (`/api/v1/analytics/*`).
 */

import type { FastifyInstance } from "fastify";
import type { AnalyticsService } from "../../modules/analytics/index.js";
import type { AuthService } from "../../modules/auth/index.js";
import { createAnalyticsController } from "../controllers/analytics-controller.js";
import { createAuthGuard } from "../middleware/auth-guard.js";

/** Options required to register analytics routes. */
export interface AnalyticsRoutesOptions {
  readonly analyticsService: AnalyticsService;
  readonly authService: AuthService;
}

/** Registers `/api/v1/analytics/*` endpoints behind session authentication. */
export function registerAnalyticsRoutes(
  app: FastifyInstance,
  options: AnalyticsRoutesOptions,
): void {
  const controller = createAnalyticsController(options.analyticsService);
  const authGuard = createAuthGuard(options.authService);

  app.get("/api/v1/analytics/summary", { preHandler: [authGuard] }, controller.summary);
  app.get("/api/v1/analytics/timeseries", { preHandler: [authGuard] }, controller.timeseries);
  app.get("/api/v1/analytics/breakdown", { preHandler: [authGuard] }, controller.breakdown);
  app.get("/api/v1/analytics/top-urls", { preHandler: [authGuard] }, controller.topUrls);
  app.get("/api/v1/analytics/recent", { preHandler: [authGuard] }, controller.recent);
}
