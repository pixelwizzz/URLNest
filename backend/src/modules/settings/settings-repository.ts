/**
 * PostgreSQL repository for singleton application retention settings (`app_settings`).
 */

import { eq } from "drizzle-orm";
import { DependencyUnavailableError, type UpdateSettingsRequest } from "@urlnest/shared";
import type { AppDatabase } from "../../database/client.js";
import { appSettings, type AppSettingsRow } from "../../database/schema.js";

/** Repository contract for reading and updating retention configuration. */
export interface SettingsRepository {
  /** Returns the singleton settings row, creating default values if absent. */
  getOrCreate(): Promise<AppSettingsRow>;
  /** Updates retention day windows and refreshes `updated_at`. */
  update(patch: UpdateSettingsRequest, updatedAt: Date): Promise<AppSettingsRow>;
}

/** Creates a Drizzle-backed SettingsRepository. */
export function createSettingsRepository(db: AppDatabase): SettingsRepository {
  return {
    async getOrCreate(): Promise<AppSettingsRow> {
      try {
        const [existing] = await db
          .select()
          .from(appSettings)
          .where(eq(appSettings.id, true))
          .limit(1);
        if (existing) return existing;

        await db
          .insert(appSettings)
          .values({ id: true, rawRetentionDays: 90, visitorRetentionDays: 90 })
          .onConflictDoNothing();

        const [created] = await db
          .select()
          .from(appSettings)
          .where(eq(appSettings.id, true))
          .limit(1);
        if (!created) {
          throw new DependencyUnavailableError("Failed to initialize application settings.");
        }
        return created;
      } catch (error: unknown) {
        if (error instanceof DependencyUnavailableError) throw error;
        throw new DependencyUnavailableError("Failed to read application settings.", error);
      }
    },

    async update(patch: UpdateSettingsRequest, updatedAt: Date): Promise<AppSettingsRow> {
      try {
        await this.getOrCreate();
        const [updated] = await db
          .update(appSettings)
          .set({
            ...(patch.rawRetentionDays !== undefined
              ? { rawRetentionDays: patch.rawRetentionDays }
              : {}),
            ...(patch.visitorRetentionDays !== undefined
              ? { visitorRetentionDays: patch.visitorRetentionDays }
              : {}),
            updatedAt,
          })
          .where(eq(appSettings.id, true))
          .returning();

        if (!updated) {
          throw new DependencyUnavailableError("Failed to update application settings.");
        }
        return updated;
      } catch (error: unknown) {
        if (error instanceof DependencyUnavailableError) throw error;
        throw new DependencyUnavailableError("Failed to update application settings.", error);
      }
    },
  };
}
