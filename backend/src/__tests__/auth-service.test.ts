/**
 * Unit tests for AuthService session idle/absolute expiration and CSRF validation
 * using an injected clock and an in-memory AuthRepository test double.
 */

import { describe, expect, it } from "vitest";
import { CsrfInvalidError, UnauthenticatedError } from "@urlnest/shared";
import type { SessionRow, UserRow } from "../database/schema.js";
import {
  createAuthService,
  hashPassword,
  SESSION_ABSOLUTE_TIMEOUT_MS,
  SESSION_IDLE_TIMEOUT_MS,
  type AuthRepository,
} from "../modules/auth/index.js";

/** Creates a minimal in-memory AuthRepository for clock-driven unit tests. */
function createInMemoryAuthRepository(initialUser?: UserRow): {
  repository: AuthRepository;
  sessionsMap: Map<string, SessionRow>;
} {
  const usersList: UserRow[] = initialUser ? [initialUser] : [];
  const sessionsMap = new Map<string, SessionRow>();

  const repository: AuthRepository = {
    hasAnyUser: () => Promise.resolve(usersList.length > 0),
    createAdminUser: ({ email, passwordHash }) => {
      const row: UserRow = {
        id: 1n,
        email,
        passwordHash,
        createdAt: new Date(0),
        updatedAt: new Date(0),
        singleton: true,
      };
      usersList.push(row);
      return Promise.resolve(row);
    },
    findUserByEmail: (email) => Promise.resolve(usersList.find((user) => user.email === email)),
    findUserById: (id) => Promise.resolve(usersList.find((user) => user.id === id)),
    createSession: (params) => {
      sessionsMap.set(params.tokenHash.toString("hex"), {
        tokenHash: params.tokenHash,
        userId: params.userId,
        csrfToken: params.csrfToken,
        createdAt: params.createdAt,
        lastSeenAt: params.lastSeenAt,
        expiresAt: params.expiresAt,
      });
      return Promise.resolve();
    },
    findSessionWithUser: (tokenHash) => {
      const session = sessionsMap.get(tokenHash.toString("hex"));
      if (!session) return Promise.resolve(undefined);
      const user = usersList.find((item) => item.id === session.userId);
      if (!user) return Promise.resolve(undefined);
      return Promise.resolve({ session, user });
    },
    touchSessionLastSeen: (tokenHash, lastSeenAt) => {
      const session = sessionsMap.get(tokenHash.toString("hex"));
      if (session) {
        session.lastSeenAt = lastSeenAt;
      }
      return Promise.resolve();
    },
    deleteSessionByTokenHash: (tokenHash) => {
      sessionsMap.delete(tokenHash.toString("hex"));
      return Promise.resolve();
    },
    updatePasswordAndRevokeSessions: (userId, passwordHash, updatedAt) => {
      const user = usersList.find((item) => item.id === userId);
      if (user) {
        user.passwordHash = passwordHash;
        user.updatedAt = updatedAt;
      }
      for (const [key, session] of sessionsMap) {
        if (session.userId === userId) {
          sessionsMap.delete(key);
        }
      }
      return Promise.resolve();
    },
  };

  return { repository, sessionsMap };
}

describe("AuthService session expiry and CSRF rules", () => {
  it("enforces 24h idle timeout and 7d absolute timeout via injected clock", async () => {
    // Seed one user and step time forward to test idle vs absolute expiration.
    let nowMs = 1_700_000_000_000;
    const passwordHash = await hashPassword("valid-admin-password-123");
    const { repository, sessionsMap } = createInMemoryAuthRepository({
      id: 1n,
      email: "admin@example.com",
      passwordHash,
      createdAt: new Date(nowMs),
      updatedAt: new Date(nowMs),
      singleton: true,
    });

    const service = createAuthService({
      repository,
      setupToken: "setup-token-1234567890",
      now: () => nowMs,
    });

    const login = await service.login({
      email: "admin@example.com",
      password: "valid-admin-password-123",
    });
    expect(sessionsMap.size).toBe(1);

    // Within idle timeout (23 hours): succeeds and refreshes lastSeenAt.
    nowMs += SESSION_IDLE_TIMEOUT_MS - 60_000;
    const active = await service.authenticateSession(login.sessionToken);
    expect(active.user.email).toBe("admin@example.com");

    // Jump 24 hours without activity: idle timeout deletes the session.
    nowMs += SESSION_IDLE_TIMEOUT_MS + 1;
    await expect(service.authenticateSession(login.sessionToken)).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
    expect(sessionsMap.size).toBe(0);

    // Log in again and stay active daily until just past the 7-day absolute limit.
    const secondLogin = await service.login({
      email: "admin@example.com",
      password: "valid-admin-password-123",
    });
    expect(secondLogin.expiresAt.getTime()).toBe(nowMs + SESSION_ABSOLUTE_TIMEOUT_MS);
    for (let day = 1; day <= 6; day += 1) {
      nowMs += 23 * 60 * 60 * 1000;
      await service.authenticateSession(secondLogin.sessionToken);
    }

    nowMs = secondLogin.expiresAt.getTime() + 1;
    await expect(service.authenticateSession(secondLogin.sessionToken)).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  it("rejects missing or mismatched CSRF tokens", () => {
    const { repository } = createInMemoryAuthRepository();
    const service = createAuthService({
      repository,
      setupToken: "setup-token-1234567890",
    });

    expect(() => service.verifyCsrfToken("abc123", "abc123")).not.toThrow();
    expect(() => service.verifyCsrfToken("abc123", undefined)).toThrow(CsrfInvalidError);
    expect(() => service.verifyCsrfToken("abc123", "wrong")).toThrow(CsrfInvalidError);
  });
});
