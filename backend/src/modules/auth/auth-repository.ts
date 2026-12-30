/**
 * PostgreSQL repository for administrator accounts and session persistence.
 */

import { eq } from "drizzle-orm";
import { AlreadySetUpError, DependencyUnavailableError } from "@urlnest/shared";
import type { AppDatabase } from "../../database/client.js";
import { sessions, users, type SessionRow, type UserRow } from "../../database/schema.js";

/** Parameters required to create the initial singleton administrator. */
export interface CreateAdminUserParams {
  readonly email: string;
  readonly passwordHash: string;
}

/** Parameters required to persist a new authenticated session. */
export interface CreateSessionParams {
  readonly tokenHash: Buffer;
  readonly userId: bigint;
  readonly csrfToken: string;
  readonly createdAt: Date;
  readonly lastSeenAt: Date;
  readonly expiresAt: Date;
}

/** Combined session and owning user record returned during cookie authentication. */
export interface SessionWithUser {
  readonly session: SessionRow;
  readonly user: UserRow;
}

/** Repository contract encapsulating SQL queries for the auth module. */
export interface AuthRepository {
  /** Returns true if an administrator account already exists. */
  hasAnyUser(): Promise<boolean>;
  /** Inserts the singleton administrator row or throws AlreadySetUpError on race conflict. */
  createAdminUser(params: CreateAdminUserParams): Promise<UserRow>;
  /** Finds an administrator account by normalized lowercase email. */
  findUserByEmail(email: string): Promise<UserRow | undefined>;
  /** Finds an administrator account by numeric primary key. */
  findUserById(userId: bigint): Promise<UserRow | undefined>;
  /** Stores a new session row keyed by SHA-256 token hash. */
  createSession(params: CreateSessionParams): Promise<void>;
  /** Looks up an active session joined with its administrator account. */
  findSessionWithUser(tokenHash: Buffer): Promise<SessionWithUser | undefined>;
  /** Updates the session's `last_seen_at` timestamp for idle timeout tracking. */
  touchSessionLastSeen(tokenHash: Buffer, lastSeenAt: Date): Promise<void>;
  /** Deletes a single session row by token hash. */
  deleteSessionByTokenHash(tokenHash: Buffer): Promise<void>;
  /** Atomically updates the administrator password and revokes all existing sessions. */
  updatePasswordAndRevokeSessions(
    userId: bigint,
    passwordHash: string,
    updatedAt: Date,
  ): Promise<void>;
}

/** Extracts the PostgreSQL SQLSTATE error code from Drizzle/pg wrapped errors if present. */
function getPostgresErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as { code?: unknown; cause?: unknown };
  if (typeof record.code === "string") return record.code;
  if (record.cause !== undefined) return getPostgresErrorCode(record.cause);
  return undefined;
}

/** Maps database connectivity/timeout errors into DependencyUnavailableError. */
function wrapDatabaseError(error: unknown): never {
  if (error instanceof AlreadySetUpError) throw error;
  const code = getPostgresErrorCode(error);
  // 23505 (unique_violation) on users.singleton/email means setup already completed concurrently.
  if (code === "23505") {
    throw new AlreadySetUpError();
  }
  throw new DependencyUnavailableError("Database operation failed.", error);
}

/** Creates a Drizzle-backed AuthRepository. */
export function createAuthRepository(db: AppDatabase): AuthRepository {
  return {
    async hasAnyUser(): Promise<boolean> {
      try {
        const rows = await db.select({ id: users.id }).from(users).limit(1);
        return rows.length > 0;
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async createAdminUser(params: CreateAdminUserParams): Promise<UserRow> {
      try {
        const [created] = await db
          .insert(users)
          .values({
            email: params.email,
            passwordHash: params.passwordHash,
            singleton: true,
          })
          .returning();

        if (!created) {
          throw new DependencyUnavailableError("Failed to insert administrator user.");
        }
        return created;
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async findUserByEmail(email: string): Promise<UserRow | undefined> {
      try {
        const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        return row;
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async findUserById(userId: bigint): Promise<UserRow | undefined> {
      try {
        const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
        return row;
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async createSession(params: CreateSessionParams): Promise<void> {
      try {
        await db.insert(sessions).values({
          tokenHash: params.tokenHash,
          userId: params.userId,
          csrfToken: params.csrfToken,
          createdAt: params.createdAt,
          lastSeenAt: params.lastSeenAt,
          expiresAt: params.expiresAt,
        });
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async findSessionWithUser(tokenHash: Buffer): Promise<SessionWithUser | undefined> {
      try {
        const [row] = await db
          .select({
            session: sessions,
            user: users,
          })
          .from(sessions)
          .innerJoin(users, eq(sessions.userId, users.id))
          .where(eq(sessions.tokenHash, tokenHash))
          .limit(1);
        return row;
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async touchSessionLastSeen(tokenHash: Buffer, lastSeenAt: Date): Promise<void> {
      try {
        await db.update(sessions).set({ lastSeenAt }).where(eq(sessions.tokenHash, tokenHash));
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async deleteSessionByTokenHash(tokenHash: Buffer): Promise<void> {
      try {
        await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },

    async updatePasswordAndRevokeSessions(
      userId: bigint,
      passwordHash: string,
      updatedAt: Date,
    ): Promise<void> {
      try {
        await db.transaction(async (tx) => {
          await tx.update(users).set({ passwordHash, updatedAt }).where(eq(users.id, userId));
          await tx.delete(sessions).where(eq(sessions.userId, userId));
        });
      } catch (error: unknown) {
        wrapDatabaseError(error);
      }
    },
  };
}
