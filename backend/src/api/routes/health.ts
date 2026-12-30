/**
 * Health check route definitions (/health/live and /health/ready).
 */

import type { FastifyInstance } from "fastify";
import {
  createReadyHealthHandler,
  handleLiveHealth,
  type HealthProbes,
} from "../controllers/health-controller.js";

/** Registers liveness and readiness endpoints on the Fastify instance. */
export function registerHealthRoutes(app: FastifyInstance, probes: HealthProbes): void {
  app.get("/health/live", handleLiveHealth);
  app.get("/health/ready", createReadyHealthHandler(probes));
}
