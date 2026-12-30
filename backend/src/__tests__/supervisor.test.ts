/**
 * Unit tests for the process supervisor verifying peer termination on unexpected exit,
 * stalled-worker heartbeat detection, and SIGTERM graceful shutdown.
 */

import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { runSupervisor, type SupervisedChild } from "../supervisor.js";

/** In-memory fake child process supporting kill signals and exit events. */
class FakeChild extends EventEmitter implements SupervisedChild {
  public pid: number | undefined;
  public exitCode: number | null = null;
  public readonly signalsReceived: Array<NodeJS.Signals | number | undefined> = [];

  /** Creates a fake child process with the given numeric PID. */
  public constructor(pid: number) {
    super();
    this.pid = pid;
  }

  /** Simulates delivering a signal and immediately emitting the child exit event. */
  public kill(signal?: NodeJS.Signals | number): boolean {
    this.signalsReceived.push(signal);
    if (this.exitCode === null) {
      this.exitCode = 0;
      this.emit("exit", 0, typeof signal === "string" ? signal : null);
    }
    return true;
  }
}

describe("runSupervisor", () => {
  it("stops the peer process and exits non-zero when the worker exits unexpectedly", async () => {
    const api = new FakeChild(101);
    const worker = new FakeChild(102);
    let exitCode: number | undefined;

    const handle = runSupervisor({
      spawnProcess: (name) => (name === "api" ? api : worker),
      checkRedisAndWorker: () => Promise.resolve({ redisOk: true, workerOk: true }),
      logger: { info: () => {}, error: () => {} },
      onExit: (code) => {
        exitCode = code;
      },
    });

    worker.exitCode = 1;
    worker.emit("exit", 1, null);

    await new Promise((resolve) => setTimeout(resolve, 10));
    handle.dispose();

    expect(api.signalsReceived).toContain("SIGTERM");
    expect(exitCode).toBe(1);
  });

  it("terminates gracefully with exit code 0 on SIGTERM", async () => {
    const api = new FakeChild(201);
    const worker = new FakeChild(202);
    let exitCode: number | undefined;

    const handle = runSupervisor({
      spawnProcess: (name) => (name === "api" ? api : worker),
      checkRedisAndWorker: () => Promise.resolve({ redisOk: true, workerOk: true }),
      logger: { info: () => {}, error: () => {} },
      onExit: (code) => {
        exitCode = code;
      },
    });

    await handle.shutdown("SIGTERM", 0);
    handle.dispose();

    expect(api.signalsReceived).toContain("SIGTERM");
    expect(worker.signalsReceived).toContain("SIGTERM");
    expect(exitCode).toBe(0);
  });

  it("exits non-zero if worker heartbeat disappears while Redis is reachable", async () => {
    const api = new FakeChild(301);
    const worker = new FakeChild(302);
    let exitCode: number | undefined;

    const handle = runSupervisor({
      spawnProcess: (name) => (name === "api" ? api : worker),
      checkRedisAndWorker: () => Promise.resolve({ redisOk: true, workerOk: false }),
      logger: { info: () => {}, error: () => {} },
      onExit: (code) => {
        exitCode = code;
      },
      heartbeatCheckMs: 15,
      startupGraceMs: 0,
    });

    await new Promise((resolve) => setTimeout(resolve, 60));
    handle.dispose();

    expect(api.signalsReceived).toContain("SIGTERM");
    expect(worker.signalsReceived).toContain("SIGTERM");
    expect(exitCode).toBe(1);
  });
});
