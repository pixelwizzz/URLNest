/**
 * Redis Streams consumer loop handling XREADGROUP, XAUTOCLAIM recovery,
 * worker heartbeat updates, exponential backoff on DB outages, and retention scheduling.
 */

import {
  ANALYTICS_CONSUMER_GROUP,
  CLICKS_STREAM_KEY,
  WORKER_RECLAIM_IDLE_MS,
} from "@urlnest/shared";
import type { WorkerRedisClient } from "../cache/redis-client.js";
import type { AppDatabase } from "../database/client.js";
import { processClickBatch, type WorkerLogger } from "../worker/click-processor.js";
import { runRetentionCleanup } from "../worker/retention-job.js";

/** Heartbeat refresh cadence (10s) and key TTL (30s) per system-design.md. */
export const HEARTBEAT_INTERVAL_MS = 10_000;
export const HEARTBEAT_TTL_SECONDS = 30;

/** Maximum backoff delay (30s) when PostgreSQL is unreachable. */
export const MAX_BACKOFF_MS = 30_000;

/** Default retention sweep interval (24 hours). */
export const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Options configuring the stream consumer runtime loop. */
export interface StreamConsumerOptions {
  readonly db: AppDatabase;
  readonly redis: WorkerRedisClient;
  readonly consumerName?: string;
  readonly logger?: WorkerLogger;
  readonly batchSize?: number;
  readonly blockMs?: number;
  readonly reclaimIdleMs?: number;
}

/** Handle allowing graceful shutdown of the running stream consumer loop. */
export interface StreamConsumerHandle {
  /** Signals the consumer loop to finish its active batch and resolve. */
  stop(): Promise<void>;
}

/** Sleeps for `ms` milliseconds unless aborted early by shutdown. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Starts the analytics consumer loop (heartbeat, XAUTOCLAIM, XREADGROUP, retention)
 * and returns a `stop()` handle for graceful draining.
 */
export async function startStreamConsumer(
  options: StreamConsumerOptions,
): Promise<StreamConsumerHandle> {
  const {
    db,
    redis,
    consumerName = `worker-${process.pid}`,
    logger,
    batchSize = 50,
    blockMs = 1_000,
    reclaimIdleMs = WORKER_RECLAIM_IDLE_MS,
  } = options;

  await redis.ensureConsumerGroup(CLICKS_STREAM_KEY, ANALYTICS_CONSUMER_GROUP);
  await redis.setHeartbeat(HEARTBEAT_TTL_SECONDS, new Date().toISOString());

  let stopping = false;
  let lastReclaimAtMs = 0;
  let lastRetentionAtMs = 0;
  let failureCount = 0;

  // Refresh worker heartbeat periodically so the supervisor can detect stalled loops.
  const heartbeatTimer = setInterval(() => {
    if (stopping) return;
    void redis
      .setHeartbeat(HEARTBEAT_TTL_SECONDS, new Date().toISOString())
      .catch((err: unknown) => {
        logger?.warn(
          { reason: err instanceof Error ? err.message : "redis error" },
          "Failed to refresh worker heartbeat",
        );
      });
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref();

  /** Executes one iteration: reclaim stale pending messages, read new ones, and prune if due. */
  async function runLoop(): Promise<void> {
    while (!stopping) {
      try {
        const nowMs = Date.now();

        // Reclaim stale pending messages periodically and check XPENDING delivery counts.
        if (nowMs - lastReclaimAtMs >= Math.min(reclaimIdleMs, 15_000)) {
          lastReclaimAtMs = nowMs;
          const pendingMeta = await redis.listPending(
            CLICKS_STREAM_KEY,
            ANALYTICS_CONSUMER_GROUP,
            batchSize,
          );
          const deliveryMap = new Map<string, number>();
          for (const item of pendingMeta) {
            deliveryMap.set(item.id, item.deliveryCount);
          }

          const reclaimed = await redis.autoClaim(
            CLICKS_STREAM_KEY,
            ANALYTICS_CONSUMER_GROUP,
            consumerName,
            reclaimIdleMs,
            batchSize,
          );
          if (reclaimed.length > 0) {
            await processClickBatch(reclaimed, {
              db,
              redis,
              deliveryCounts: deliveryMap,
              ...(logger ? { logger } : {}),
            });
          }
        }

        if (stopping) break;

        // Read new events from the consumer group.
        const entries = await redis.readGroup(
          CLICKS_STREAM_KEY,
          ANALYTICS_CONSUMER_GROUP,
          consumerName,
          batchSize,
          blockMs,
        );

        if (entries.length > 0) {
          await processClickBatch(entries, {
            db,
            redis,
            ...(logger ? { logger } : {}),
          });
        }

        // Run retention pruning once at startup and every 24h thereafter.
        if (!stopping && Date.now() - lastRetentionAtMs >= RETENTION_INTERVAL_MS) {
          lastRetentionAtMs = Date.now();
          const pruned = await runRetentionCleanup(db);
          if (
            pruned.deletedClickEvents > 0 ||
            pruned.deletedDailyVisitors > 0 ||
            pruned.deletedSessions > 0
          ) {
            logger?.info({ ...pruned }, "Completed scheduled retention cleanup");
          }
        }

        failureCount = 0;
      } catch (error: unknown) {
        if (stopping) break;
        failureCount += 1;
        const backoffMs = Math.min(MAX_BACKOFF_MS, 1_000 * 2 ** (failureCount - 1));
        logger?.error(
          {
            failureCount,
            backoffMs,
            reason: error instanceof Error ? error.message : "worker error",
          },
          "Worker batch failed; backing off before retry",
        );
        await delay(backoffMs);
      }
    }
  }

  const loopPromise = runLoop();

  return {
    async stop(): Promise<void> {
      stopping = true;
      clearInterval(heartbeatTimer);
      await loopPromise;
    },
  };
}
