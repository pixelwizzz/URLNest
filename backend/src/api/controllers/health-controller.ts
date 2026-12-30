/**
 * Controller translating liveness and readiness dependency checks into HTTP responses.
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import type {
  DependencyCheck,
  LiveHealthResponse,
  ReadinessStatus,
  ReadyHealthResponse,
} from "@urlnest/shared";

/** Dependency probes injected into the health controller. */
export interface HealthProbes {
  checkDatabase(): Promise<DependencyCheck>;
  checkRedis(): Promise<DependencyCheck>;
  checkWorker(): Promise<DependencyCheck>;
}

/** Handles GET /health/live by returning an immediate 200 OK payload. */
export function handleLiveHealth(_request: FastifyRequest, reply: FastifyReply): FastifyReply {
  const payload: LiveHealthResponse = {
    status: "ok",
    timestamp: new Date().toISOString(),
  };
  return reply.code(200).send(payload);
}

/**
 * Handles GET /health/ready by probing PostgreSQL, Redis, and worker heartbeat.
 * Returns 503 if PostgreSQL is down; returns 200 ("ok" or "degraded") otherwise,
 * because redirects continue operating via PostgreSQL when Redis/worker is down.
 */
export function createReadyHealthHandler(probes: HealthProbes) {
  return async function handleReadyHealth(
    _request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    // Run all dependency probes concurrently to keep readiness checks fast.
    const [database, redis, worker] = await Promise.all([
      probes.checkDatabase(),
      probes.checkRedis(),
      probes.checkWorker(),
    ]);

    // Determine aggregate readiness status per api-contracts.md.
    let status: ReadinessStatus = "ok";
    let statusCode = 200;

    if (database.status === "down") {
      status = "unavailable";
      statusCode = 503;
    } else if (redis.status !== "ok" || worker.status !== "ok") {
      status = "degraded";
      statusCode = 200;
    }

    const payload: ReadyHealthResponse = {
      status,
      timestamp: new Date().toISOString(),
      checks: {
        database,
        redis,
        worker,
      },
    };

    return reply.code(statusCode).send(payload);
  };
}
