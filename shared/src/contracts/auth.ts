/**
 * Shared Zod schemas and inferred TypeScript types for setup and authentication endpoints.
 */

import { z } from "zod";

/** Password length bounds enforced across setup, login, and password change. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** Validated email address normalized to lowercase and trimmed. */
export const EmailSchema = z.string().trim().toLowerCase().email().max(255);

/** Validated password preserving exact caller bytes within length bounds. */
export const PasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`);

/** Public administrator profile returned by setup and auth endpoints. */
export const AuthUserSchema = z.object({
  id: z.string().min(1),
  email: EmailSchema,
  createdAt: z.string().datetime(),
});

/** Public administrator profile type. */
export type AuthUser = z.infer<typeof AuthUserSchema>;

/** Response payload for GET /api/v1/setup. */
export const SetupStatusResponseSchema = z.object({
  isSetUp: z.boolean(),
});

/** Setup status response payload. */
export type SetupStatusResponse = z.infer<typeof SetupStatusResponseSchema>;

/** Request payload for POST /api/v1/setup. */
export const SetupRequestSchema = z.object({
  setupToken: z.string().min(1),
  email: EmailSchema,
  password: PasswordSchema,
});

/** Initial setup request payload. */
export type SetupRequest = z.infer<typeof SetupRequestSchema>;

/** Response payload for POST /api/v1/setup. */
export const SetupResponseSchema = z.object({
  user: AuthUserSchema,
});

/** Initial setup response payload. */
export type SetupResponse = z.infer<typeof SetupResponseSchema>;

/** Request payload for POST /api/v1/auth/login. */
export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

/** Login request payload. */
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

/** Response payload for POST /api/v1/auth/login and GET /api/v1/auth/me. */
export const AuthSessionResponseSchema = z.object({
  user: AuthUserSchema,
  csrfToken: z.string().min(1),
});

/** Authenticated session payload. */
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

/** Request payload for PUT /api/v1/auth/password. */
export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  newPassword: PasswordSchema,
});

/** Password change request payload. */
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;
