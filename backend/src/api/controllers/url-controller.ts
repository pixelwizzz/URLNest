/**
 * Controller handling authenticated URL management CRUD endpoints (`/api/v1/urls`).
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import {
  CreateUrlRequestSchema,
  ListUrlsQuerySchema,
  RateLimitedError,
  UnauthenticatedError,
  UpdateUrlRequestSchema,
  ValidationError,
} from "@urlnest/shared";
import type { RateLimiter } from "../../modules/auth/index.js";
import type { UrlService } from "../../modules/urls/index.js";
import { parseRequestPayload } from "../middleware/validation.js";

/** Dependencies injected into the URL management controller. */
export interface UrlControllerDeps {
  readonly urlService: UrlService;
  readonly createRateLimiter: RateLimiter;
}

/** Parses a positive integer string route parameter into a bigint ID. */
function parseUrlIdParam(params: unknown): bigint {
  const id = (params as { id?: unknown } | undefined)?.id;
  if (typeof id !== "string" || !/^\d+$/.test(id)) {
    throw new ValidationError("Invalid URL identifier.", [{ field: "id", issue: "invalid_id" }]);
  }
  const parsed = BigInt(id);
  if (parsed <= 0n) {
    throw new ValidationError("Invalid URL identifier.", [{ field: "id", issue: "invalid_id" }]);
  }
  return parsed;
}

/** Creates Fastify route handlers for `/api/v1/urls` endpoints. */
export function createUrlController(deps: UrlControllerDeps) {
  const { urlService, createRateLimiter } = deps;

  return {
    /** Creates a new short URL with rate limiting and input validation. */
    create: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      if (!request.authSession) {
        throw new UnauthenticatedError();
      }

      const limit = createRateLimiter.consume(`url-create:${request.ip}`);
      if (!limit.allowed) {
        throw new RateLimitedError(limit.retryAfterSeconds);
      }

      const input = parseRequestPayload(CreateUrlRequestSchema, request.body);
      const created = await urlService.createUrl(request.authSession.userId, input);
      return reply.code(201).send(created);
    },

    /** Lists non-deleted short URLs with search, status filtering, and cursor pagination. */
    list: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const query = parseRequestPayload(ListUrlsQuerySchema, request.query);
      const result = await urlService.listUrls(query);
      return reply.code(200).send(result);
    },

    /** Returns a single short URL resource by numeric ID. */
    getById: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const id = parseUrlIdParam(request.params);
      const url = await urlService.getUrlById(id);
      return reply.code(200).send(url);
    },

    /** Updates destination URL, expiration, or active state and invalidates Redis cache. */
    update: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const id = parseUrlIdParam(request.params);
      const input = parseRequestPayload(UpdateUrlRequestSchema, request.body);
      const updated = await urlService.updateUrl(id, input);
      return reply.code(200).send(updated);
    },

    /** Soft-deletes a short URL and invalidates Redis cache. */
    remove: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const id = parseUrlIdParam(request.params);
      await urlService.deleteUrl(id);
      return reply.code(204).send();
    },
  };
}
