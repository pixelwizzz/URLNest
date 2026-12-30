/**
 * Controller handling initial single-administrator setup status and creation.
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import { RateLimitedError, SetupRequestSchema } from "@urlnest/shared";
import type { AuthService, RateLimiter } from "../../modules/auth/index.js";
import { parseRequestPayload } from "../middleware/validation.js";

/** Dependencies injected into the setup controller. */
export interface SetupControllerDeps {
  readonly authService: AuthService;
  readonly rateLimiter: RateLimiter;
}

/** Creates route handlers for `GET /api/v1/setup` and `POST /api/v1/setup`. */
export function createSetupController(deps: SetupControllerDeps) {
  const { authService, rateLimiter } = deps;

  return {
    /** Reports whether URLNest already has its administrator account. */
    getStatus: async (_request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const status = await authService.getSetupStatus();
      return reply.code(200).send(status);
    },

    /** Validates `SETUP_TOKEN` and creates the initial administrator account. */
    completeSetup: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      // Rate limit setup attempts per IP before inspecting token or hashing password.
      const limit = rateLimiter.consume(`setup:${request.ip}`);
      if (!limit.allowed) {
        throw new RateLimitedError(limit.retryAfterSeconds);
      }

      const input = parseRequestPayload(SetupRequestSchema, request.body);
      const response = await authService.setupAdmin(input);
      return reply.code(201).send(response);
    },
  };
}
