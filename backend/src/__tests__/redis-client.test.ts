/**
 * Regression tests for Redis client lazy-connect concurrency and fail-fast readiness checks.
 */

import { describe, expect, it, vi } from "vitest";

const { connectSpy, pingSpy, getSpy, quitSpy } = vi.hoisted(() => ({
  connectSpy: vi.fn(),
  pingSpy: vi.fn(),
  getSpy: vi.fn(),
  quitSpy: vi.fn(),
}));

vi.mock("ioredis", () => {
  /** Minimal in-memory ioredis stub simulating lazyConnect + enableOfflineQueue: false. */
  class MockRedis {
    public status: "wait" | "connecting" | "ready" | "end" = "wait";

    /** Simulates registering an ioredis event listener. */
    public on(): this {
      return this;
    }

    /** Simulates an asynchronous TCP/TLS handshake before transitioning to ready. */
    public async connect(): Promise<void> {
      connectSpy();
      this.status = "connecting";
      await new Promise((resolve) => setTimeout(resolve, 15));
      this.status = "ready";
    }

    /** Simulates PING, failing if called before the socket is ready. */
    public ping(): Promise<string> {
      if (this.status !== "ready") {
        return Promise.reject(new Error(`Stream isn't writeable (status=${this.status})`));
      }
      pingSpy();
      return Promise.resolve("PONG");
    }

    /** Simulates GET, failing if called before the socket is ready. */
    public get(key: string): Promise<string | null> {
      if (this.status !== "ready") {
        return Promise.reject(new Error(`Stream isn't writeable (status=${this.status})`));
      }
      getSpy(key);
      return Promise.resolve("alive");
    }

    /** Simulates closing the Redis socket via QUIT. */
    public quit(): Promise<"OK"> {
      this.status = "end";
      quitSpy();
      return Promise.resolve("OK");
    }
  }

  return { Redis: MockRedis };
});

import { WORKER_HEARTBEAT_KEY, createRedisClient } from "../cache/redis-client.js";

describe("createRedisClient lazyConnect concurrency", () => {
  it("coalesces concurrent ensureConnected calls so ping and heartbeat share one handshake", async () => {
    connectSpy.mockClear();
    pingSpy.mockClear();
    getSpy.mockClear();

    const client = createRedisClient("redis://127.0.0.1:6379", 50);

    const [pingResult, heartbeatResult] = await Promise.all([
      client.ping(),
      client.checkWorkerHeartbeat(),
    ]);

    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(pingResult.status).toBe("ok");
    expect(heartbeatResult.status).toBe("ok");
    expect(pingSpy).toHaveBeenCalledTimes(1);
    expect(getSpy).toHaveBeenCalledWith(WORKER_HEARTBEAT_KEY);

    await client.close();
    expect(quitSpy).toHaveBeenCalledTimes(1);
  });
});
