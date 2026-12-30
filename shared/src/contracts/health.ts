/**
 * Shared Zod schemas and inferred TypeScript types for /health/live and /health/ready.
 */

import { z } from "zod";

/** Health state reported for an individual backend dependency. */
export const DependencyStateSchema = z.enum(["ok", "degraded", "down", "not_configured"]);

/** Individual dependency health state. */
export type DependencyState = z.infer<typeof DependencyStateSchema>;

/** Zod schema for the liveness probe response (GET /health/live). */
export const LiveHealthResponseSchema = z.object({
  status: z.literal("ok"),
  timestamp: z.string().datetime(),
});

/** Liveness probe response payload. */
export type LiveHealthResponse = z.infer<typeof LiveHealthResponseSchema>;

/** Zod schema for individual dependency status details in readiness checks. */
export const DependencyCheckSchema = z.object({
  status: DependencyStateSchema,
  latencyMs: z.number().nonnegative().optional(),
  detail: z.string().optional(),
});

/** Individual dependency check result. */
export type DependencyCheck = z.infer<typeof DependencyCheckSchema>;

/** Overall readiness state for the application container. */
export const ReadinessStatusSchema = z.enum(["ok", "degraded", "unavailable"]);

/** Overall readiness status. */
export type ReadinessStatus = z.infer<typeof ReadinessStatusSchema>;

/** Zod schema for the readiness probe response (GET /health/ready). */
export const ReadyHealthResponseSchema = z.object({
  status: ReadinessStatusSchema,
  timestamp: z.string().datetime(),
  checks: z.object({
    database: DependencyCheckSchema,
    redis: DependencyCheckSchema,
    worker: DependencyCheckSchema,
  }),
});

/** Readiness probe response payload. */
export type ReadyHealthResponse = z.infer<typeof ReadyHealthResponseSchema>;
