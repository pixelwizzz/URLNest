/**
 * Business logic for reading and updating data retention settings.
 */

import type { AppSettingsResponse, UpdateSettingsRequest } from "@urlnest/shared";
import type { AppSettingsRow } from "../../database/schema.js";
import type { SettingsRepository } from "./settings-repository.js";

/** Dependencies injected into SettingsService. */
export interface SettingsServiceOptions {
  readonly repository: SettingsRepository;
  readonly now?: () => number;
}

/** Public contract exposed by the settings module. */
export interface SettingsService {
  /** Fetches the current retention policy settings. */
  getSettings(): Promise<AppSettingsResponse>;
  /** Updates retention day limits and returns the updated policy. */
  updateSettings(input: UpdateSettingsRequest): Promise<AppSettingsResponse>;
}

/** Maps a database row to the public AppSettingsResponse contract. */
function toSettingsResponse(row: AppSettingsRow): AppSettingsResponse {
  return {
    rawRetentionDays: row.rawRetentionDays,
    visitorRetentionDays: row.visitorRetentionDays,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Creates the SettingsService. */
export function createSettingsService(options: SettingsServiceOptions): SettingsService {
  const { repository, now = () => Date.now() } = options;

  return {
    async getSettings(): Promise<AppSettingsResponse> {
      const row = await repository.getOrCreate();
      return toSettingsResponse(row);
    },

    async updateSettings(input: UpdateSettingsRequest): Promise<AppSettingsResponse> {
      const updated = await repository.update(input, new Date(now()));
      return toSettingsResponse(updated);
    },
  };
}
