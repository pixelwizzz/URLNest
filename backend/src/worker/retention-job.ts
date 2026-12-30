/**
 * Batched retention cleanup job pruning old raw clicks, expired daily visitor hashes,
 * and expired PostgreSQL sessions while keeping permanent aggregate rollups intact.
 */

import { sql } from "drizzle-orm";
import type { AppDatabase } from "../database/client.js";
import { createSettingsRepository } from "../modules/settings/index.js";

/** Default maximum rows deleted per batch to avoid long PostgreSQL table locks. */
export const DEFAULT_RETENTION_BATCH_SIZE = 1_000;

/** Summary of rows pruned during a retention sweep. */
export interface RetentionCleanupResult {
  readonly deletedClickEvents: number;
  readonly deletedDailyVisitors: number;
  readonly deletedSessions: number;
}

/** Milliseconds in a single UTC day. */
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Executes batched deletes until fewer than `batchSize` expired rows remain. */
async function deleteInBatches(
  runBatch: () => Promise<number>,
  batchSize: number,
): Promise<number> {
  let totalDeleted = 0;
  // Cap iterations defensively so a single tick never starves shutdown indefinitely.
  for (let round = 0; round < 100; round += 1) {
    const deleted = await runBatch();
    totalDeleted += deleted;
    if (deleted < batchSize) break;
  }
  return totalDeleted;
}

/**
 * Deletes expired `click_events`, `daily_visitors`, and `sessions` in bounded batches
 * based on `app_settings`. Permanent `daily_analytics` and `daily_dimension_analytics` stay intact.
 */
export async function runRetentionCleanup(
  db: AppDatabase,
  nowDate = new Date(),
  batchSize = DEFAULT_RETENTION_BATCH_SIZE,
): Promise<RetentionCleanupResult> {
  const settingsRepo = createSettingsRepository(db);
  const settings = await settingsRepo.getOrCreate();

  const rawCutoffTs = new Date(nowDate.getTime() - settings.rawRetentionDays * MS_PER_DAY);
  const visitorCutoffDate = new Date(nowDate.getTime() - settings.visitorRetentionDays * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);

  const deletedClickEvents = await deleteInBatches(async () => {
    const res = await db.execute(sql`
      DELETE FROM click_events
      WHERE ctid IN (
        SELECT ctid FROM click_events
        WHERE clicked_at < ${rawCutoffTs}
        LIMIT ${batchSize}
      )
    `);
    return res.rowCount ?? 0;
  }, batchSize);

  const deletedDailyVisitors = await deleteInBatches(async () => {
    const res = await db.execute(sql`
      DELETE FROM daily_visitors
      WHERE ctid IN (
        SELECT ctid FROM daily_visitors
        WHERE date < ${visitorCutoffDate}::date
        LIMIT ${batchSize}
      )
    `);
    return res.rowCount ?? 0;
  }, batchSize);

  const deletedSessions = await deleteInBatches(async () => {
    const res = await db.execute(sql`
      DELETE FROM sessions
      WHERE ctid IN (
        SELECT ctid FROM sessions
        WHERE expires_at < ${nowDate}
        LIMIT ${batchSize}
      )
    `);
    return res.rowCount ?? 0;
  }, batchSize);

  return {
    deletedClickEvents,
    deletedDailyVisitors,
    deletedSessions,
  };
}
