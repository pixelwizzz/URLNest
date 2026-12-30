/**
 * Shared Zod schemas, constants, and inferred types for URL management and redirects.
 */

import { z } from "zod";

/** Reserved root path segments that can never be used as generated codes or aliases. */
export const RESERVED_SHORT_CODES = [
  "api",
  "app",
  "docs",
  "login",
  "setup",
  "health",
  "assets",
  "static",
  "favicon.ico",
  "robots.txt",
] as const;

/** Lowercase lookup set for case-insensitive reserved route protection. */
export const RESERVED_SHORT_CODE_SET: ReadonlySet<string> = new Set(
  RESERVED_SHORT_CODES.map((code) => code.toLowerCase()),
);

/** Short code / custom alias constraints. */
export const SHORT_CODE_MIN_LENGTH = 3;
export const SHORT_CODE_MAX_LENGTH = 32;
export const SHORT_CODE_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;

/** Maximum accepted destination URL length. */
export const ORIGINAL_URL_MAX_LENGTH = 2048;

/** Computed lifecycle status of a short URL. */
export const UrlStatusSchema = z.enum(["active", "inactive", "expired"]);

/** Lifecycle status type for a short URL. */
export type UrlStatus = z.infer<typeof UrlStatusSchema>;

/** Validated custom alias schema (length, character set, and reserved word exclusion). */
export const AliasSchema = z
  .string()
  .min(SHORT_CODE_MIN_LENGTH, `Alias must be at least ${SHORT_CODE_MIN_LENGTH} characters.`)
  .max(SHORT_CODE_MAX_LENGTH, `Alias must be at most ${SHORT_CODE_MAX_LENGTH} characters.`)
  .regex(SHORT_CODE_PATTERN, "Alias may contain only A-Z, a-z, 0-9, _ and -.")
  .refine(
    (alias) => !RESERVED_SHORT_CODE_SET.has(alias.toLowerCase()),
    "That alias is reserved by the application.",
  );

/** Validated URL object returned by management endpoints. */
export const UrlObjectSchema = z.object({
  id: z.string().min(1),
  shortCode: z.string().min(1),
  shortUrl: z.string().url(),
  originalUrl: z.string().min(1),
  isCustom: z.boolean(),
  status: UrlStatusSchema,
  expiresAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  totalClicks: z.number().int().nonnegative(),
});

/** Public URL resource representation. */
export type UrlObject = z.infer<typeof UrlObjectSchema>;

/** Request payload for POST /api/v1/urls. */
export const CreateUrlRequestSchema = z.object({
  originalUrl: z.string().trim().min(1).max(ORIGINAL_URL_MAX_LENGTH),
  alias: AliasSchema.optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

/** Create URL request payload. */
export type CreateUrlRequest = z.infer<typeof CreateUrlRequestSchema>;

/** Request payload for PATCH /api/v1/urls/:id. */
export const UpdateUrlRequestSchema = z
  .object({
    originalUrl: z.string().trim().min(1).max(ORIGINAL_URL_MAX_LENGTH).optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.originalUrl !== undefined || data.expiresAt !== undefined || data.isActive !== undefined,
    "Provide at least one field to update.",
  );

/** Update URL request payload. */
export type UpdateUrlRequest = z.infer<typeof UpdateUrlRequestSchema>;

/** Response payload for PATCH /api/v1/urls/:id (includes optional cache warning). */
export const UpdateUrlResponseSchema = UrlObjectSchema.extend({
  warning: z.string().optional(),
});

/** Update URL response payload. */
export type UpdateUrlResponse = z.infer<typeof UpdateUrlResponseSchema>;

/** Sort fields supported by GET /api/v1/urls. */
export const UrlSortFieldSchema = z.enum(["createdAt", "totalClicks"]);

/** Sort directions supported by GET /api/v1/urls. */
export const SortOrderSchema = z.enum(["asc", "desc"]);

/** Query parameters accepted by GET /api/v1/urls. */
export const ListUrlsQuerySchema = z.object({
  search: z.string().trim().max(256).optional(),
  status: UrlStatusSchema.optional(),
  sort: UrlSortFieldSchema.default("createdAt"),
  order: SortOrderSchema.default("desc"),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

/** Parsed query parameters for listing URLs. */
export type ListUrlsQuery = z.infer<typeof ListUrlsQuerySchema>;

/** Response payload for GET /api/v1/urls. */
export const ListUrlsResponseSchema = z.object({
  items: z.array(UrlObjectSchema),
  nextCursor: z.string().nullable(),
});

/** Paginated list of URLs response payload. */
export type ListUrlsResponse = z.infer<typeof ListUrlsResponseSchema>;
