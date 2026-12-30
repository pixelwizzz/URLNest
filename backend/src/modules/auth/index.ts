/**
 * Public exports for the URLNest authentication module.
 */

export { createAuthRepository, type AuthRepository } from "./auth-repository.js";
export {
  createAuthService,
  SESSION_ABSOLUTE_TIMEOUT_MS,
  SESSION_IDLE_TIMEOUT_MS,
  type AuthenticatedSession,
  type AuthService,
  type LoginResult,
} from "./auth-service.js";
export { createRateLimiter, type RateLimiter, type RateLimitResult } from "./rate-limiter.js";
export {
  ARGON2_OPTIONS,
  hashPassword,
  timingSafeEqualStrings,
  verifyPassword,
} from "./password.js";
