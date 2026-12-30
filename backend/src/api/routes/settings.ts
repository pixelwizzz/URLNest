/**
 * Route definitions for application retention settings (`/api/v1/settings`).
 */

import type { FastifyInstance } from "fastify";
import type { AuthService } from "../../modules/auth/index.js";
import type { SettingsService } from "../../modules/settings/index.js";
import { createSettingsController } from "../controllers/settings-controller.js";
import { createAuthGuard } from "../middleware/auth-guard.js";
import { createCsrfGuard } from "../middleware/csrf-guard.js";

/** Options required to register settings routes. */
export interface SettingsRoutesOptions {
  readonly settingsService: SettingsService;
  readonly authService: AuthService;
  readonly publicBaseUrl: string;
}

/** Registers `/api/v1/settings` behind session and CSRF protection. */
export function registerSettingsRoutes(app: FastifyInstance, options: SettingsRoutesOptions): void {
  const controller = createSettingsController(options.settingsService);
  const authGuard = createAuthGuard(options.authService);
  const csrfGuard = createCsrfGuard(options.authService, options.publicBaseUrl);

  app.get("/api/v1/settings", { preHandler: [authGuard] }, controller.get);
  app.patch("/api/v1/settings", { preHandler: [authGuard, csrfGuard] }, controller.update);
}
