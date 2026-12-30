/**
 * Serves built frontend static assets and SPA routes (`/`, `/app/*`, `/docs/*`, `/login`, `/setup`)
 * before the root `/:code` redirect route.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";

/** Resolves the compiled frontend `dist` directory in production Docker or monorepo builds. */
export function resolveFrontendDistDir(baseDir: string): string | undefined {
  const candidates = [
    path.resolve(baseDir, "../public"),
    path.resolve(baseDir, "../../frontend/dist"),
  ];
  return candidates.find((candidate) => existsSync(path.join(candidate, "index.html")));
}

/** Registers static asset serving and SPA history fallbacks on the Fastify instance. */
export function registerSpaRoutes(app: FastifyInstance, staticDir: string): void {
  void app.register(fastifyStatic, {
    root: staticDir,
    prefix: "/",
    wildcard: false,
    index: false,
  });

  app.get("/", (_request, reply) => reply.sendFile("index.html"));
  app.get("/login", (_request, reply) => reply.sendFile("index.html"));
  app.get("/setup", (_request, reply) => reply.sendFile("index.html"));
  app.get("/app", (_request, reply) => reply.sendFile("index.html"));
  app.get("/app/*", (_request, reply) => reply.sendFile("index.html"));
  app.get("/docs", (_request, reply) => reply.sendFile("index.html"));
  app.get("/docs/*", (_request, reply) => reply.sendFile("index.html"));
}
