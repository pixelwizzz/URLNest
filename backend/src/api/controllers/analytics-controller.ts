/**
 * Controller handling authenticated analytics query endpoints (`/api/v1/analytics/*`).
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import {
  AnalyticsBreakdownQuerySchema,
  AnalyticsDateRangeQuerySchema,
  AnalyticsRecentQuerySchema,
  AnalyticsTimeseriesQuerySchema,
  AnalyticsTopUrlsQuerySchema,
} from "@urlnest/shared";
import type { AnalyticsService } from "../../modules/analytics/index.js";
import { parseRequestPayload } from "../middleware/validation.js";

/** Creates Fastify route handlers for `/api/v1/analytics/*`. */
export function createAnalyticsController(analyticsService: AnalyticsService) {
  return {
    /** Returns global link count, range click sum, and retention-aware unique visitor estimate. */
    summary: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const query = parseRequestPayload(AnalyticsDateRangeQuerySchema, request.query);
      const data = await analyticsService.getSummary(query.from, query.to);
      return reply.code(200).send(data);
    },

    /** Returns zero-filled UTC daily click counts globally or for a single URL. */
    timeseries: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const query = parseRequestPayload(AnalyticsTimeseriesQuerySchema, request.query);
      const urlId = query.urlId !== undefined ? BigInt(query.urlId) : undefined;
      const data = await analyticsService.getTimeseries(query.from, query.to, urlId);
      return reply.code(200).send(data);
    },

    /** Returns click totals grouped by country, device, browser, or referrer host. */
    breakdown: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const query = parseRequestPayload(AnalyticsBreakdownQuerySchema, request.query);
      const urlId = query.urlId !== undefined ? BigInt(query.urlId) : undefined;
      const data = await analyticsService.getBreakdown(
        query.dimension,
        query.from,
        query.to,
        urlId,
      );
      return reply.code(200).send(data);
    },

    /** Returns top non-deleted URLs ranked by clicks within the date range. */
    topUrls: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const query = parseRequestPayload(AnalyticsTopUrlsQuerySchema, request.query);
      const data = await analyticsService.getTopUrls(query.from, query.to, query.limit);
      return reply.code(200).send(data);
    },

    /** Returns recent non-bot click activity within the date range. */
    recent: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const query = parseRequestPayload(AnalyticsRecentQuerySchema, request.query);
      const data = await analyticsService.getRecent(query.from, query.to, query.limit);
      return reply.code(200).send(data);
    },
  };
}
