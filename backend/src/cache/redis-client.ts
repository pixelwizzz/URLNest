/**
 * Redis client wrappers for fail-fast API cache/publish calls and blocking-safe
 * analytics worker consumer-group operations.
 */

import { Redis } from "ioredis";
import type { DependencyCheck } from "@urlnest/shared";

/** Redis key written periodically by the analytics worker. */
export const WORKER_HEARTBEAT_KEY = "urlnest:worker:heartbeat";

/** Raw entry decoded from a Redis Stream XREADGROUP or XAUTOCLAIM response. */
export interface RawStreamEntry {
  readonly id: string;
  readonly fields: Record<string, string>;
}

/** Pending entry delivery metadata returned by XPENDING. */
export interface PendingMessageMeta {
  readonly id: string;
  readonly consumer: string;
  readonly idleMs: number;
  readonly deliveryCount: number;
}

/** Interface describing Redis operations exposed to API health, cache, and publisher. */
export interface RedisClient {
  /** Pings Redis with a bounded timeout to verify connectivity. */
  ping(): Promise<DependencyCheck>;
  /** Checks whether the analytics worker heartbeat key is present in Redis. */
  checkWorkerHeartbeat(): Promise<DependencyCheck>;
  /** Reads a string value by key, returning null if absent. */
  get(key: string): Promise<string | null>;
  /** Sets a string value with an expiration in seconds. */
  setEx(key: string, ttlSeconds: number, value: string): Promise<void>;
  /** Sets a string value with expiration only if the key does not currently exist (NX). */
  setExNx(key: string, ttlSeconds: number, value: string): Promise<boolean>;
  /** Deletes a key from Redis. */
  del(key: string): Promise<void>;
  /** Appends an entry to a bounded Redis Stream (`XADD ... MAXLEN ~`). */
  xaddBounded(
    streamKey: string,
    maxLen: number,
    fields: Record<string, string>,
  ): Promise<string | null>;
  /** Gracefully closes the Redis connection. */
  close(): Promise<void>;
}

/** Interface describing Redis Stream and heartbeat operations used by the worker. */
export interface WorkerRedisClient {
  /** Pings Redis to verify connectivity. */
  ping(): Promise<DependencyCheck>;
  /** Refreshes the worker heartbeat key with a bounded TTL in seconds. */
  setHeartbeat(ttlSeconds: number, value: string): Promise<void>;
  /** Ensures the stream and consumer group exist, starting at ID "0" on first creation. */
  ensureConsumerGroup(streamKey: string, groupName: string): Promise<void>;
  /** Reads new entries from a consumer group with optional blocking wait. */
  readGroup(
    streamKey: string,
    groupName: string,
    consumerName: string,
    count: number,
    blockMs: number,
  ): Promise<RawStreamEntry[]>;
  /** Reclaims idle pending entries via XAUTOCLAIM. */
  autoClaim(
    streamKey: string,
    groupName: string,
    consumerName: string,
    minIdleMs: number,
    count: number,
  ): Promise<RawStreamEntry[]>;
  /** Queries XPENDING delivery counts for pending entries in the group. */
  listPending(streamKey: string, groupName: string, count: number): Promise<PendingMessageMeta[]>;
  /** Acknowledges processed or dead-lettered message IDs via XACK. */
  ack(streamKey: string, groupName: string, ids: string[]): Promise<number>;
  /** Appends an entry to a stream (used for dead-letter queuing). */
  xadd(streamKey: string, maxLen: number, fields: Record<string, string>): Promise<string | null>;
  /** Returns stream length (`XLEN`) for observability and tests. */
  xlen(streamKey: string): Promise<number>;
  /** Gracefully closes the Redis connection. */
  close(): Promise<void>;
}

/** Converts flat `[field, value, ...]` Redis Stream tuple arrays into a record. */
function parseStreamFields(rawFields: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!Array.isArray(rawFields)) return result;

  const list: unknown[] = rawFields;
  for (let index = 0; index + 1 < list.length; index += 2) {
    const key: unknown = list[index];
    const value: unknown = list[index + 1];
    if (typeof key === "string" && typeof value === "string") {
      result[key] = value;
    }
  }
  return result;
}

/** Parses `[id, [field, val, ...]]` entry tuples returned by XREADGROUP / XAUTOCLAIM. */
function parseStreamEntries(rawEntries: unknown): RawStreamEntry[] {
  if (!Array.isArray(rawEntries)) return [];
  const entries: RawStreamEntry[] = [];
  const list: unknown[] = rawEntries;

  for (const item of list) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const tuple: unknown[] = item;
    const id: unknown = tuple[0];
    const fields: unknown = tuple[1];
    if (typeof id === "string") {
      entries.push({ id, fields: parseStreamFields(fields) });
    }
  }
  return entries;
}

/** Flattens a key-value map into Redis XADD argument pairs. */
function flattenFields(fields: Record<string, string>): string[] {
  const args: string[] = [];
  for (const [key, value] of Object.entries(fields)) {
    args.push(key, value);
  }
  return args;
}

/** Creates a fail-fast Redis client for API redirects that never queues commands offline. */
export function createRedisClient(redisUrl: string, timeoutMs: number): RedisClient {
  const redis = new Redis(redisUrl, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: Math.max(timeoutMs, 500),
    commandTimeout: timeoutMs,
    retryStrategy: (attempt) => Math.min(attempt * 200, 2_000),
  });

  // Attach an error listener so ioredis does not emit unhandled error events during outages.
  redis.on("error", () => {
    // Readiness and redirect callers handle command failures explicitly.
  });

  let connectPromise: Promise<void> | null = null;

  /** Ensures the lazy connection has reached ready state before issuing commands. */
  async function ensureConnected(): Promise<void> {
    if (redis.status === "ready") return;
    if (redis.status === "wait") {
      connectPromise ??= redis.connect().finally(() => {
        connectPromise = null;
      });
    }
    if (connectPromise) {
      await connectPromise;
    }
  }

  return {
    async ping(): Promise<DependencyCheck> {
      const startedAt = performance.now();
      try {
        await ensureConnected();
        const reply: string = await redis.ping();
        if (reply !== "PONG") {
          return { status: "degraded", detail: `unexpected ping reply: ${reply}` };
        }
        const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
        return { status: "ok", latencyMs };
      } catch (error: unknown) {
        const detail = error instanceof Error ? error.message : "redis error";
        return { status: "down", detail };
      }
    },

    async checkWorkerHeartbeat(): Promise<DependencyCheck> {
      const startedAt = performance.now();
      try {
        await ensureConnected();
        const heartbeat = await redis.get(WORKER_HEARTBEAT_KEY);
        const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;

        if (heartbeat === null) {
          return {
            status: "down",
            latencyMs,
            detail: "worker heartbeat missing",
          };
        }

        return { status: "ok", latencyMs };
      } catch (error: unknown) {
        const detail = error instanceof Error ? error.message : "redis unavailable";
        return { status: "degraded", detail };
      }
    },

    async get(key: string): Promise<string | null> {
      await ensureConnected();
      return redis.get(key);
    },

    async setEx(key: string, ttlSeconds: number, value: string): Promise<void> {
      await ensureConnected();
      await redis.set(key, value, "EX", ttlSeconds);
    },

    async setExNx(key: string, ttlSeconds: number, value: string): Promise<boolean> {
      await ensureConnected();
      const result = await redis.set(key, value, "EX", ttlSeconds, "NX");
      return result === "OK";
    },

    async del(key: string): Promise<void> {
      await ensureConnected();
      await redis.del(key);
    },

    async xaddBounded(
      streamKey: string,
      maxLen: number,
      fields: Record<string, string>,
    ): Promise<string | null> {
      await ensureConnected();
      return redis.xadd(streamKey, "MAXLEN", "~", String(maxLen), "*", ...flattenFields(fields));
    },

    async close(): Promise<void> {
      try {
        await redis.quit();
      } catch {
        redis.disconnect();
      }
    },
  };
}

/** Creates a Redis client with generous timeouts suitable for blocking XREADGROUP loops. */
export function createWorkerRedisClient(redisUrl: string): WorkerRedisClient {
  const redis = new Redis(redisUrl, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 2,
    connectTimeout: 2_000,
    commandTimeout: 10_000,
    retryStrategy: (attempt) => Math.min(attempt * 500, 5_000),
  });

  redis.on("error", () => {
    // Worker loop handles transient Redis errors explicitly.
  });

  let connectPromise: Promise<void> | null = null;

  /** Ensures the lazy connection has reached ready state before issuing commands. */
  async function ensureConnected(): Promise<void> {
    if (redis.status === "ready") return;
    if (redis.status === "wait") {
      connectPromise ??= redis.connect().finally(() => {
        connectPromise = null;
      });
    }
    if (connectPromise) {
      await connectPromise;
    }
  }

  return {
    async ping(): Promise<DependencyCheck> {
      const startedAt = performance.now();
      try {
        await ensureConnected();
        const reply: string = await redis.ping();
        const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
        return reply === "PONG"
          ? { status: "ok", latencyMs }
          : { status: "degraded", detail: `unexpected ping: ${reply}` };
      } catch (error: unknown) {
        const detail = error instanceof Error ? error.message : "redis error";
        return { status: "down", detail };
      }
    },

    async setHeartbeat(ttlSeconds: number, value: string): Promise<void> {
      await ensureConnected();
      await redis.set(WORKER_HEARTBEAT_KEY, value, "EX", ttlSeconds);
    },

    async ensureConsumerGroup(streamKey: string, groupName: string): Promise<void> {
      await ensureConnected();
      try {
        // Use ID "0" so events published before the worker starts are still processed.
        await redis.xgroup("CREATE", streamKey, groupName, "0", "MKSTREAM");
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : "";
        if (!message.includes("BUSYGROUP")) {
          throw error;
        }
      }
    },

    async readGroup(
      streamKey: string,
      groupName: string,
      consumerName: string,
      count: number,
      blockMs: number,
    ): Promise<RawStreamEntry[]> {
      await ensureConnected();
      const response = (await redis.xreadgroup(
        "GROUP",
        groupName,
        consumerName,
        "COUNT",
        String(count),
        "BLOCK",
        String(blockMs),
        "STREAMS",
        streamKey,
        ">",
      )) as unknown;

      if (!Array.isArray(response) || response.length === 0) return [];
      const firstStream: unknown = (response as unknown[])[0];
      if (!Array.isArray(firstStream) || firstStream.length < 2) return [];
      return parseStreamEntries((firstStream as unknown[])[1]);
    },

    async autoClaim(
      streamKey: string,
      groupName: string,
      consumerName: string,
      minIdleMs: number,
      count: number,
    ): Promise<RawStreamEntry[]> {
      await ensureConnected();
      const response = (await redis.xautoclaim(
        streamKey,
        groupName,
        consumerName,
        String(minIdleMs),
        "0-0",
        "COUNT",
        String(count),
      )) as unknown;

      if (!Array.isArray(response) || response.length < 2) return [];
      return parseStreamEntries(response[1]);
    },

    async listPending(
      streamKey: string,
      groupName: string,
      count: number,
    ): Promise<PendingMessageMeta[]> {
      await ensureConnected();
      const response = (await redis.xpending(
        streamKey,
        groupName,
        "-",
        "+",
        String(count),
      )) as unknown;
      if (!Array.isArray(response)) return [];

      const items: PendingMessageMeta[] = [];
      const rows: unknown[] = response;
      for (const row of rows) {
        if (!Array.isArray(row) || row.length < 4) continue;
        const tuple: unknown[] = row;
        const id: unknown = tuple[0];
        const consumer: unknown = tuple[1];
        const idleMs: unknown = tuple[2];
        const deliveryCount: unknown = tuple[3];
        if (
          typeof id === "string" &&
          typeof consumer === "string" &&
          typeof idleMs === "number" &&
          typeof deliveryCount === "number"
        ) {
          items.push({ id, consumer, idleMs, deliveryCount });
        }
      }
      return items;
    },

    async ack(streamKey: string, groupName: string, ids: string[]): Promise<number> {
      if (ids.length === 0) return 0;
      await ensureConnected();
      return redis.xack(streamKey, groupName, ...ids);
    },

    async xadd(
      streamKey: string,
      maxLen: number,
      fields: Record<string, string>,
    ): Promise<string | null> {
      await ensureConnected();
      return redis.xadd(streamKey, "MAXLEN", "~", String(maxLen), "*", ...flattenFields(fields));
    },

    async xlen(streamKey: string): Promise<number> {
      await ensureConnected();
      return redis.xlen(streamKey);
    },

    async close(): Promise<void> {
      try {
        await redis.quit();
      } catch {
        redis.disconnect();
      }
    },
  };
}
