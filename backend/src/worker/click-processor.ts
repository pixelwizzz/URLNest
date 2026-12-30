/**
 * Transactional click event processor with idempotent deduplication,
 * aggregate upserts, poison-pill dead-lettering, and delivery-limit protection.
 */

import { sql } from "drizzle-orm";
import {
  ANALYTICS_CONSUMER_GROUP,
  CLICKS_DLQ_STREAM_KEY,
  CLICKS_STREAM_KEY,
  CLICKS_STREAM_MAX_LEN,
  ClickEventV1Schema,
  WORKER_MAX_DELIVERIES,
  type ClickEventV1,
} from "@urlnest/shared";
import type { RawStreamEntry, WorkerRedisClient } from "../cache/redis-client.js";
import type { AppDatabase } from "../database/client.js";
import { clickEvents } from "../database/schema.js";
import { parseUserAgent } from "../modules/analytics/ua-parser.js";

/** Minimal logger subset used by the worker batch processor. */
export interface WorkerLogger {
  info(obj: Record<string, unknown>, message: string): void;
  warn(obj: Record<string, unknown>, message: string): void;
  error(obj: Record<string, unknown>, message: string): void;
}

/** Result summary returned after processing a batch of stream messages. */
export interface ProcessBatchResult {
  readonly ackedCount: number;
  readonly insertedCount: number;
  readonly duplicateCount: number;
  readonly dlqCount: number;
}

/** Extracts the PostgreSQL SQLSTATE code from Drizzle/pg errors if present. */
function getPgCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as { code?: unknown; cause?: unknown };
  if (typeof record.code === "string") return record.code;
  if (record.cause !== undefined) return getPgCode(record.cause);
  return undefined;
}

/** Moves a raw stream entry to `urlnest:clicks:dlq` and acknowledges it in the primary group. */
async function sendToDeadLetter(
  redis: WorkerRedisClient,
  entry: RawStreamEntry,
  reason: string,
  deliveryCount: number,
  logger?: WorkerLogger,
): Promise<void> {
  await redis.xadd(CLICKS_DLQ_STREAM_KEY, CLICKS_STREAM_MAX_LEN, {
    originalId: entry.id,
    reason,
    deliveryCount: String(deliveryCount),
    payload: entry.fields.payload ?? "",
    deadLetteredAt: new Date().toISOString(),
  });
  await redis.ack(CLICKS_STREAM_KEY, ANALYTICS_CONSUMER_GROUP, [entry.id]);
  logger?.warn(
    { event: "worker.dlq", streamId: entry.id, reason, deliveryCount },
    "Moved click event to dead-letter stream",
  );
}

/**
 * Persists a validated ClickEventV1 in a single PostgreSQL transaction.
 * Returns `true` if a new raw event was inserted, or `false` if deduplicated by `event_id`.
 */
async function persistClickTransaction(db: AppDatabase, event: ClickEventV1): Promise<boolean> {
  const clickedAt = new Date(event.occurredAt);
  const utcDate = clickedAt.toISOString().slice(0, 10);
  const urlId = BigInt(event.urlId);
  const visitorHashBuf = event.visitorHash ? Buffer.from(event.visitorHash, "hex") : null;
  const parsedUa = parseUserAgent(event.userAgent);

  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(clickEvents)
      .values({
        eventId: event.eventId,
        urlId,
        clickedAt,
        country: event.country,
        browser: parsedUa.browser,
        device: parsedUa.device,
        referrerHost: event.referrerHost,
        visitorHash: visitorHashBuf,
        isBot: parsedUa.isBot,
      })
      .onConflictDoNothing({ target: clickEvents.eventId })
      .returning({ id: clickEvents.id });

    // Duplicate delivery: stop before updating aggregates so counts never double.
    if (inserted.length === 0) {
      return false;
    }

    // Bots are persisted and flagged in click_events, but excluded from dashboard totals.
    if (parsedUa.isBot) {
      return true;
    }

    await tx.execute(sql`
      INSERT INTO daily_analytics (url_id, date, total_clicks)
      VALUES (${urlId}, ${utcDate}::date, 1)
      ON CONFLICT (url_id, date)
      DO UPDATE SET total_clicks = daily_analytics.total_clicks + 1
    `);

    const countryVal = event.country ?? "unknown";
    const referrerVal = event.referrerHost ?? "direct";

    // Upsert all 4 breakdown dimensions cleanly in one parameterized statement.
    await tx.execute(sql`
      INSERT INTO daily_dimension_analytics (url_id, date, dimension, value, clicks)
      VALUES
        (${urlId}, ${utcDate}::date, 'country', ${countryVal}, 1),
        (${urlId}, ${utcDate}::date, 'device', ${parsedUa.device}, 1),
        (${urlId}, ${utcDate}::date, 'browser', ${parsedUa.browser}, 1),
        (${urlId}, ${utcDate}::date, 'referrer', ${referrerVal}, 1)
      ON CONFLICT (url_id, date, dimension, value)
      DO UPDATE SET clicks = daily_dimension_analytics.clicks + 1
    `);

    if (visitorHashBuf !== null) {
      await tx.execute(sql`
        INSERT INTO daily_visitors (url_id, date, visitor_hash)
        VALUES (${urlId}, ${utcDate}::date, ${visitorHashBuf})
        ON CONFLICT (url_id, date, visitor_hash) DO NOTHING
      `);
    }

    return true;
  });
}

/**
 * Processes a batch of Redis Stream entries: enforces delivery limits, validates Zod schemas,
 * persists atomically in PostgreSQL, and calls `XACK` only after commit.
 * Throws on PostgreSQL infrastructure outages so the worker pauses and retries instead of DLQ-ing.
 */
export async function processClickBatch(
  entries: RawStreamEntry[],
  deps: {
    readonly db: AppDatabase;
    readonly redis: WorkerRedisClient;
    readonly deliveryCounts?: ReadonlyMap<string, number>;
    readonly logger?: WorkerLogger;
  },
): Promise<ProcessBatchResult> {
  const { db, redis, deliveryCounts, logger } = deps;
  let ackedCount = 0;
  let insertedCount = 0;
  let duplicateCount = 0;
  let dlqCount = 0;

  for (const entry of entries) {
    const deliveries = deliveryCounts?.get(entry.id) ?? 1;
    if (deliveries > WORKER_MAX_DELIVERIES) {
      await sendToDeadLetter(redis, entry, "max_deliveries_exceeded", deliveries, logger);
      dlqCount += 1;
      ackedCount += 1;
      continue;
    }

    let parsedEvent: ClickEventV1;
    try {
      const rawJson: unknown = JSON.parse(entry.fields.payload ?? "");
      const validated = ClickEventV1Schema.safeParse(rawJson);
      if (!validated.success) {
        await sendToDeadLetter(redis, entry, "invalid_event_schema", deliveries, logger);
        dlqCount += 1;
        ackedCount += 1;
        continue;
      }
      parsedEvent = validated.data;
    } catch {
      await sendToDeadLetter(redis, entry, "invalid_json", deliveries, logger);
      dlqCount += 1;
      ackedCount += 1;
      continue;
    }

    try {
      const inserted = await persistClickTransaction(db, parsedEvent);
      await redis.ack(CLICKS_STREAM_KEY, ANALYTICS_CONSUMER_GROUP, [entry.id]);
      ackedCount += 1;
      if (inserted) {
        insertedCount += 1;
      } else {
        duplicateCount += 1;
      }
    } catch (error: unknown) {
      // Foreign key violation (23503) means the referenced url_id does not exist — dead-letter it.
      if (getPgCode(error) === "23503") {
        await sendToDeadLetter(redis, entry, "unknown_url_id", deliveries, logger);
        dlqCount += 1;
        ackedCount += 1;
        continue;
      }
      // Infrastructure/DB errors must propagate so the worker backs off instead of DLQ-ing good events.
      throw error;
    }
  }

  return { ackedCount, insertedCount, duplicateCount, dlqCount };
}
