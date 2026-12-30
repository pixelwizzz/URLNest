/**
 * Shared Zod schemas and inferred TypeScript types for application retention settings.
 */

import { z } from "zod";

/** Retention bounds (in days) enforced for raw clicks and unique visitor hashes. */
export const RETENTION_MIN_DAYS = 1;
export const RETENTION_MAX_DAYS = 3650;

/** Response payload for `GET /api/v1/settings` and `PATCH /api/v1/settings`. */
export const AppSettingsResponseSchema = z.object({
  rawRetentionDays: z.number().int().min(RETENTION_MIN_DAYS).max(RETENTION_MAX_DAYS),
  visitorRetentionDays: z.number().int().min(RETENTION_MIN_DAYS).max(RETENTION_MAX_DAYS),
  updatedAt: z.string().datetime(),
});

/** Application retention settings representation. */
export type AppSettingsResponse = z.infer<typeof AppSettingsResponseSchema>;

/** Request payload for `PATCH /api/v1/settings`. */
export const UpdateSettingsRequestSchema = z
  .object({
    rawRetentionDays: z.number().int().min(RETENTION_MIN_DAYS).max(RETENTION_MAX_DAYS).optional(),
    visitorRetentionDays: z
      .number()
      .int()
      .min(RETENTION_MIN_DAYS)
      .max(RETENTION_MAX_DAYS)
      .optional(),
  })
  .refine(
    (data) => data.rawRetentionDays !== undefined || data.visitorRetentionDays !== undefined,
    "Provide at least one setting to update.",
  );

/** Retention settings update payload. */
export type UpdateSettingsRequest = z.infer<typeof UpdateSettingsRequestSchema>;
