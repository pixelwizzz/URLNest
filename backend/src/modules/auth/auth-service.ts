/**
 * Authentication and initial setup business logic.
 * Contains no Fastify or HTTP transport dependencies.
 */

import {
  AlreadySetUpError,
  CsrfInvalidError,
  InvalidCredentialsError,
  SetupTokenInvalidError,
  UnauthenticatedError,
  type AuthSessionResponse,
  type AuthUser,
  type ChangePasswordRequest,
  type LoginRequest,
  type SetupRequest,
  type SetupResponse,
  type SetupStatusResponse,
} from "@urlnest/shared";
import type { UserRow } from "../../database/schema.js";
import type { AuthRepository } from "./auth-repository.js";
import {
  generateCsrfToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  timingSafeEqualStrings,
  verifyDummyPassword,
  verifyPassword,
} from "./password.js";

/** Idle session timeout: 24 hours in milliseconds. */
export const SESSION_IDLE_TIMEOUT_MS = 24 * 60 * 60 * 1000;

/** Absolute session lifetime: 7 days in milliseconds. */
export const SESSION_ABSOLUTE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000;

/** Dependencies injected into the auth service. */
export interface AuthServiceOptions {
  readonly repository: AuthRepository;
  readonly setupToken: string | undefined;
  readonly now?: () => number;
}

/** Authenticated session context returned after verifying a session cookie. */
export interface AuthenticatedSession {
  readonly user: AuthUser;
  readonly userId: bigint;
  readonly csrfToken: string;
  readonly tokenHash: Buffer;
}

/** Login result containing the API payload and raw cookie metadata for the controller. */
export interface LoginResult {
  readonly response: AuthSessionResponse;
  readonly sessionToken: string;
  readonly expiresAt: Date;
}

/** Public service contract exposed by the auth module. */
export interface AuthService {
  /** Reports whether initial administrator setup has already completed. */
  getSetupStatus(): Promise<SetupStatusResponse>;
  /** Validates `SETUP_TOKEN` and creates the single administrator account. */
  setupAdmin(input: SetupRequest): Promise<SetupResponse>;
  /** Verifies administrator credentials and creates a persistent PostgreSQL session. */
  login(input: LoginRequest): Promise<LoginResult>;
  /** Validates a raw session token against idle and absolute expiration rules. */
  authenticateSession(rawSessionToken: string): Promise<AuthenticatedSession>;
  /** Deletes the specified session row from PostgreSQL. */
  logout(tokenHash: Buffer): Promise<void>;
  /** Verifies the current password, updates the hash, and revokes all active sessions. */
  changePassword(userId: bigint, input: ChangePasswordRequest): Promise<void>;
  /** Verifies a request's CSRF token against the session's bound CSRF token. */
  verifyCsrfToken(expectedToken: string, providedToken: string | undefined): void;
}

/** Maps a database user row to the public camelCase API user contract. */
function toAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id.toString(),
    email: row.email,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Creates the authentication service implementing setup, login, sessions, and CSRF verification. */
export function createAuthService(options: AuthServiceOptions): AuthService {
  const { repository, setupToken, now = () => Date.now() } = options;

  return {
    async getSetupStatus(): Promise<SetupStatusResponse> {
      const isSetUp = await repository.hasAnyUser();
      return { isSetUp };
    },

    async setupAdmin(input: SetupRequest): Promise<SetupResponse> {
      // Fail closed if SETUP_TOKEN is not configured or does not match in constant time.
      if (!setupToken || !timingSafeEqualStrings(input.setupToken, setupToken)) {
        throw new SetupTokenInvalidError();
      }

      // Fast-path conflict check before running Argon2id; database singleton enforces races.
      const alreadySetUp = await repository.hasAnyUser();
      if (alreadySetUp) {
        throw new AlreadySetUpError();
      }

      const normalizedEmail = input.email.trim().toLowerCase();
      const passwordHash = await hashPassword(input.password);
      const created = await repository.createAdminUser({
        email: normalizedEmail,
        passwordHash,
      });

      return { user: toAuthUser(created) };
    },

    async login(input: LoginRequest): Promise<LoginResult> {
      const normalizedEmail = input.email.trim().toLowerCase();
      const user = await repository.findUserByEmail(normalizedEmail);

      // Run a real Argon2id check even on unknown emails to equalize response timing.
      if (!user) {
        await verifyDummyPassword(input.password);
        throw new InvalidCredentialsError();
      }

      const isValid = await verifyPassword(user.passwordHash, input.password);
      if (!isValid) {
        throw new InvalidCredentialsError();
      }

      // Issue a 32-byte opaque token and store only its SHA-256 digest in PostgreSQL.
      const sessionToken = generateSessionToken();
      const tokenHash = hashSessionToken(sessionToken);
      const csrfToken = generateCsrfToken();
      const currentDate = new Date(now());
      const expiresAt = new Date(currentDate.getTime() + SESSION_ABSOLUTE_TIMEOUT_MS);

      await repository.createSession({
        tokenHash,
        userId: user.id,
        csrfToken,
        createdAt: currentDate,
        lastSeenAt: currentDate,
        expiresAt,
      });

      return {
        response: {
          user: toAuthUser(user),
          csrfToken,
        },
        sessionToken,
        expiresAt,
      };
    },

    async authenticateSession(rawSessionToken: string): Promise<AuthenticatedSession> {
      if (!rawSessionToken) {
        throw new UnauthenticatedError();
      }

      const tokenHash = hashSessionToken(rawSessionToken);
      const record = await repository.findSessionWithUser(tokenHash);
      if (!record) {
        throw new UnauthenticatedError();
      }

      const currentMs = now();
      const isAbsoluteExpired = currentMs >= record.session.expiresAt.getTime();
      const isIdleExpired =
        currentMs - record.session.lastSeenAt.getTime() >= SESSION_IDLE_TIMEOUT_MS;

      // Remove expired sessions immediately so stale tokens cannot linger in PostgreSQL.
      if (isAbsoluteExpired || isIdleExpired) {
        await repository.deleteSessionByTokenHash(tokenHash);
        throw new UnauthenticatedError();
      }

      await repository.touchSessionLastSeen(tokenHash, new Date(currentMs));

      return {
        user: toAuthUser(record.user),
        userId: record.user.id,
        csrfToken: record.session.csrfToken,
        tokenHash,
      };
    },

    async logout(tokenHash: Buffer): Promise<void> {
      await repository.deleteSessionByTokenHash(tokenHash);
    },

    async changePassword(userId: bigint, input: ChangePasswordRequest): Promise<void> {
      const user = await repository.findUserById(userId);
      if (!user) {
        throw new UnauthenticatedError();
      }

      const isCurrentValid = await verifyPassword(user.passwordHash, input.currentPassword);
      if (!isCurrentValid) {
        throw new InvalidCredentialsError("Current password is incorrect.");
      }

      const nextHash = await hashPassword(input.newPassword);
      await repository.updatePasswordAndRevokeSessions(user.id, nextHash, new Date(now()));
    },

    verifyCsrfToken(expectedToken: string, providedToken: string | undefined): void {
      if (!providedToken || !timingSafeEqualStrings(expectedToken, providedToken)) {
        throw new CsrfInvalidError();
      }
    },
  };
}
