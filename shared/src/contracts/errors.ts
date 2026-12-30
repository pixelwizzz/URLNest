/**
 * Shared error codes, Zod error payload schemas, and typed AppError hierarchy
 * used across the backend API and frontend client.
 */

import { z } from "zod";

/** Stable machine-readable error codes defined by the URLNest API contract. */
export const ERROR_CODES = [
  "VALIDATION_FAILED",
  "UNAUTHENTICATED",
  "INVALID_CREDENTIALS",
  "CSRF_INVALID",
  "SETUP_TOKEN_INVALID",
  "NOT_FOUND",
  "ALIAS_TAKEN",
  "ALREADY_SET_UP",
  "RATE_LIMITED",
  "DEPENDENCY_UNAVAILABLE",
  "INTERNAL_ERROR",
] as const;

/** Zod schema for stable API error codes. */
export const ErrorCodeSchema = z.enum(ERROR_CODES);

/** Machine-readable API error code. */
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/** Zod schema for field-level validation issues. */
export const ErrorDetailSchema = z.object({
  field: z.string().min(1),
  issue: z.string().min(1),
});

/** Field-level validation detail returned with 400 responses. */
export type ErrorDetail = z.infer<typeof ErrorDetailSchema>;

/** Zod schema for the standard JSON error envelope returned by /api/v1. */
export const ApiErrorBodySchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string().min(1),
    details: z.array(ErrorDetailSchema).optional(),
    requestId: z.string().min(1),
  }),
});

/** Standard JSON error envelope returned by the API. */
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

/** Options accepted when constructing an AppError instance. */
export interface AppErrorOptions {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly message: string;
  readonly details?: ErrorDetail[] | undefined;
  readonly cause?: unknown;
}

/**
 * Base application error mapped by the centralized Fastify error handler
 * to a consistent HTTP status and JSON error envelope.
 */
export class AppError extends Error {
  /** Stable machine-readable error code. */
  public readonly code: ErrorCode;
  /** HTTP status code associated with this error. */
  public readonly statusCode: number;
  /** Optional field-level validation details. */
  public readonly details: ErrorDetail[] | undefined;

  /** Creates a typed AppError. */
  public constructor(options: AppErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.details = options.details;
  }
}

/** HTTP 400 validation error with optional field-level issues. */
export class ValidationError extends AppError {
  /** Creates a validation error for invalid user or payload input. */
  public constructor(message: string, details?: ErrorDetail[]) {
    super({
      code: "VALIDATION_FAILED",
      statusCode: 400,
      message,
      details,
    });
  }
}

/** HTTP 401 error for missing or expired sessions. */
export class UnauthenticatedError extends AppError {
  /** Creates an unauthenticated error. */
  public constructor(message = "Authentication is required.") {
    super({
      code: "UNAUTHENTICATED",
      statusCode: 401,
      message,
    });
  }
}

/** HTTP 401 error for invalid email or password credentials. */
export class InvalidCredentialsError extends AppError {
  /** Creates an invalid-credentials error. */
  public constructor(message = "Invalid email or password.") {
    super({
      code: "INVALID_CREDENTIALS",
      statusCode: 401,
      message,
    });
  }
}

/** HTTP 403 error for invalid CSRF tokens or mismatched Origin headers. */
export class CsrfInvalidError extends AppError {
  /** Creates a CSRF validation error. */
  public constructor(message = "CSRF verification failed.") {
    super({
      code: "CSRF_INVALID",
      statusCode: 403,
      message,
    });
  }
}

/** HTTP 403 error when the setup token is missing or does not match. */
export class SetupTokenInvalidError extends AppError {
  /** Creates a setup-token error. */
  public constructor(message = "Invalid setup token.") {
    super({
      code: "SETUP_TOKEN_INVALID",
      statusCode: 403,
      message,
    });
  }
}

/** HTTP 404 error when a requested resource does not exist. */
export class NotFoundError extends AppError {
  /** Creates a not-found error. */
  public constructor(message = "Resource not found.") {
    super({
      code: "NOT_FOUND",
      statusCode: 404,
      message,
    });
  }
}

/** HTTP 409 error when a custom alias or short code is already taken. */
export class AliasTakenError extends AppError {
  /** Creates an alias-taken conflict error. */
  public constructor(message = "That alias is already in use.") {
    super({
      code: "ALIAS_TAKEN",
      statusCode: 409,
      message,
    });
  }
}

/** HTTP 409 error when initial administrator setup has already completed. */
export class AlreadySetUpError extends AppError {
  /** Creates an already-set-up conflict error. */
  public constructor(message = "URLNest has already been set up.") {
    super({
      code: "ALREADY_SET_UP",
      statusCode: 409,
      message,
    });
  }
}

/** HTTP 429 error when a client exceeds a rate limit window. */
export class RateLimitedError extends AppError {
  /** Number of seconds the caller should wait before retrying. */
  public readonly retryAfterSeconds: number;

  /** Creates a rate-limited error carrying a Retry-After duration in seconds. */
  public constructor(retryAfterSeconds: number, message = "Too many attempts. Try again later.") {
    super({
      code: "RATE_LIMITED",
      statusCode: 429,
      message,
    });
    this.retryAfterSeconds = Math.max(1, Math.ceil(retryAfterSeconds));
  }
}

/** HTTP 503 error when PostgreSQL or a required dependency is unavailable. */
export class DependencyUnavailableError extends AppError {
  /** Creates a dependency-unavailable error. */
  public constructor(message = "A required dependency is unavailable.", cause?: unknown) {
    super({
      code: "DEPENDENCY_UNAVAILABLE",
      statusCode: 503,
      message,
      cause,
    });
  }
}
