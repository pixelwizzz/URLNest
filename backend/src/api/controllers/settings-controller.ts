/**
 * Controller handling application retention settings (`GET` / `PATCH /api/v1/settings`).
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import { UpdateSettingsRequestSchema } from "@urlnest/shared";
import type { SettingsService } from "../../modules/settings/index.js";
import { parseRequestPayload } from "../middleware/validation.js";

/** Creates Fastify route handlers for `/api/v1/settings`. */
export function createSettingsController(settingsService: SettingsService) {
  return {
    /** Returns current raw click and visitor retention day settings. */
    get: async (_request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const settings = await settingsService.getSettings();
      return reply.code(200).send(settings);
    },

    /** Updates retention day windows and returns the persisted settings. */
    update: async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
      const input = parseRequestPayload(UpdateSettingsRequestSchema, request.body);
      const updated = await settingsService.updateSettings(input);
      return reply.code(200).send(updated);
    },
  };
}
