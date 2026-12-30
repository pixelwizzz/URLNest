/**
 * Public redirect route registration (`GET /:code` and `HEAD /:code`).
 */

import type { FastifyInstance } from "fastify";
import type { ClickEventPublisher } from "../../events/stream-publisher.js";
import type { UrlService } from "../../modules/urls/index.js";
import { createRedirectHandler } from "../controllers/redirect-controller.js";

/** Registers public short-link redirect routes on the root namespace. */
export function registerRedirectRoutes(
  app: FastifyInstance,
  urlService: UrlService,
  clickPublisher?: ClickEventPublisher,
): void {
  const handleRedirect = createRedirectHandler(urlService, clickPublisher);
  app.get("/:code", handleRedirect);
}
