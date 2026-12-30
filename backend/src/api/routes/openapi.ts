/**
 * Route exposing the generated OpenAPI 3.1 specification at `/api/v1/openapi.json`.
 */

import type { FastifyInstance } from "fastify";
import type { AuthService } from "../../modules/auth/index.js";
import { createAuthGuard } from "../middleware/auth-guard.js";
import { buildOpenApiSpec } from "../openapi.js";

/** Options controlling OpenAPI endpoint registration and visibility. */
export interface OpenApiRouteOptions {
  readonly publicBaseUrl: string;
  readonly docsPublic: boolean;
  readonly authService?: AuthService;
}

/** Registers `GET /api/v1/openapi.json` (public when DOCS_PUBLIC=true, else authenticated). */
export function registerOpenApiRoute(app: FastifyInstance, options: OpenApiRouteOptions): void {
  const spec = buildOpenApiSpec(options.publicBaseUrl);
  const preHandler =
    !options.docsPublic && options.authService ? [createAuthGuard(options.authService)] : [];

  app.get("/api/v1/openapi.json", { preHandler }, (_request, reply) => {
    return reply.code(200).send(spec);
  });
}
