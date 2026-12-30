/**
 * Fastify application builder configuring cookies, request IDs, Pino logging,
 * centralized error mapping, health checks, authentication, URL management,
 * analytics, settings, OpenAPI docs, and public short-link redirects.
 */

import { randomUUID } from "node:crypto";
import cookie from "@fastify/cookie";
import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import { AppError, RateLimitedError, type ApiErrorBody } from "@urlnest/shared";
import type { AppConfig } from "./config/env.js";
import { createLoggerOptions } from "./config/logger.js";
import type { HealthProbes } from "./api/controllers/health-controller.js";
import { registerHealthRoutes } from "./api/routes/health.js";
import { registerSetupRoutes } from "./api/routes/setup.js";
import { registerAuthRoutes } from "./api/routes/auth.js";
import { registerUrlRoutes } from "./api/routes/urls.js";
import { registerAnalyticsRoutes } from "./api/routes/analytics.js";
import { registerSettingsRoutes } from "./api/routes/settings.js";
import { registerOpenApiRoute } from "./api/routes/openapi.js";
import { registerRedirectRoutes } from "./api/routes/redirect.js";
import { registerSpaRoutes } from "./api/routes/spa.js";
import type { ClickEventPublisher } from "./events/stream-publisher.js";
import type { AnalyticsService } from "./modules/analytics/index.js";
import type { AuthService, RateLimiter } from "./modules/auth/index.js";
import type { SettingsService } from "./modules/settings/index.js";
import type { UrlService } from "./modules/urls/index.js";

/** Authentication dependencies optionally injected into the Fastify application. */
export interface AppAuthDependencies {
  readonly authService: AuthService;
  readonly rateLimiter: RateLimiter;
  readonly publicBaseUrl: string;
  readonly cookieSecure: boolean;
  readonly docsPublic?: boolean;
}

/** URL management and redirect dependencies optionally injected into the Fastify application. */
export interface AppUrlDependencies {
  readonly urlService: UrlService;
  readonly createRateLimiter: RateLimiter;
  readonly clickPublisher?: ClickEventPublisher;
}

/** Analytics and settings dependencies optionally injected into the Fastify application. */
export interface AppAnalyticsDependencies {
  readonly analyticsService: AnalyticsService;
  readonly settingsService: SettingsService;
}

/** Options required to construct the Fastify application instance. */
export interface BuildAppOptions {
  readonly config: Pick<AppConfig, "LOG_LEVEL" | "NODE_ENV" | "TRUST_PROXY">;
  readonly healthProbes: HealthProbes;
  readonly auth?: AppAuthDependencies;
  readonly urls?: AppUrlDependencies;
  readonly analytics?: AppAnalyticsDependencies;
  readonly staticDir?: string;
}

/** Extracts or generates a safe correlation request ID for each incoming request. */
function generateRequestId(incomingHeader: string | string[] | undefined): string {
  const candidate = Array.isArray(incomingHeader) ? incomingHeader[0] : incomingHeader;
  if (candidate && /^[A-Za-z0-9_-]{8,64}$/.test(candidate)) {
    return candidate;
  }
  return `req_${randomUUID()}`;
}

/** Builds and configures the Fastify server without binding a network port. */
export function buildApp(options: BuildAppOptions): FastifyInstance {
  const { config, healthProbes, auth, urls, analytics, staticDir } = options;

  // Configure Fastify with structured Pino logging, proxy trust, and correlation IDs.
  const app = Fastify({
    logger: createLoggerOptions(config),
    ...(config.TRUST_PROXY !== undefined ? { trustProxy: config.TRUST_PROXY } : {}),
    requestIdHeader: "x-request-id",
    genReqId: (req) => generateRequestId(req.headers["x-request-id"]),
  });

  // Enable HTTP cookie parsing and serialization for session and visitor cookies.
  void app.register(cookie);

  // Expose the correlation request ID on every response for diagnostics.
  app.addHook("onSend", async (request, reply, payload) => {
    reply.header("x-request-id", request.id);
    return payload;
  });

  // Map AppError instances and framework errors into the canonical ApiErrorBody envelope.
  app.setErrorHandler((error: FastifyError | AppError | Error, request, reply) => {
    if (error instanceof RateLimitedError) {
      reply.header("Retry-After", String(error.retryAfterSeconds));
    }

    if (error instanceof AppError) {
      const body: ApiErrorBody = {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
          requestId: request.id,
        },
      };
      return reply.code(error.statusCode).send(body);
    }

    if ("validation" in error && error.validation) {
      const body: ApiErrorBody = {
        error: {
          code: "VALIDATION_FAILED",
          message: "Request validation failed.",
          requestId: request.id,
        },
      };
      return reply.code(400).send(body);
    }

    request.log.error({ err: error, requestId: request.id }, "Unhandled request error");
    const body: ApiErrorBody = {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred.",
        requestId: request.id,
      },
    };
    return reply.code(500).send(body);
  });

  // Register health, setup, authentication, management, analytics, settings, OpenAPI, and redirect routes.
  registerHealthRoutes(app, healthProbes);

  if (auth) {
    registerSetupRoutes(app, {
      authService: auth.authService,
      rateLimiter: auth.rateLimiter,
      publicBaseUrl: auth.publicBaseUrl,
    });
    registerAuthRoutes(app, {
      authService: auth.authService,
      rateLimiter: auth.rateLimiter,
      publicBaseUrl: auth.publicBaseUrl,
      cookieSecure: auth.cookieSecure,
    });
    registerOpenApiRoute(app, {
      publicBaseUrl: auth.publicBaseUrl,
      docsPublic: auth.docsPublic ?? true,
      authService: auth.authService,
    });
  }

  if (urls && auth) {
    registerUrlRoutes(app, {
      urlService: urls.urlService,
      authService: auth.authService,
      createRateLimiter: urls.createRateLimiter,
      publicBaseUrl: auth.publicBaseUrl,
    });
  }

  if (analytics && auth) {
    registerAnalyticsRoutes(app, {
      analyticsService: analytics.analyticsService,
      authService: auth.authService,
    });
    registerSettingsRoutes(app, {
      settingsService: analytics.settingsService,
      authService: auth.authService,
      publicBaseUrl: auth.publicBaseUrl,
    });
  }

  if (staticDir) {
    registerSpaRoutes(app, staticDir);
  }

  if (urls) {
    // Register root /:code redirect route after explicit /health/*, /api/*, and SPA routes.
    registerRedirectRoutes(app, urls.urlService, urls.clickPublisher);
  }

  return app;
}
