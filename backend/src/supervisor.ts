/**
 * Container process supervisor managing the isolated API (`server.js`) and
 * analytics worker (`worker.js`) child processes under `tini`.
 */

import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "./config/env.js";
import { createLogger } from "./config/logger.js";
import { createRedisClient, type RedisClient } from "./cache/redis-client.js";

/** Maximum drain wait before force-killing child processes on SIGTERM/SIGINT. */
export const SUPERVISOR_SHUTDOWN_TIMEOUT_MS = 20_000;

/** Interval between worker heartbeat health checks while Redis is reachable. */
export const SUPERVISOR_HEARTBEAT_CHECK_MS = 10_000;

/** Initial startup grace period before enforcing worker heartbeat presence. */
export const SUPERVISOR_STARTUP_GRACE_MS = 45_000;

/** Minimal child process interface abstracted for deterministic testing. */
export interface SupervisedChild {
  readonly pid?: number | undefined;
  readonly exitCode: number | null;
  kill(signal?: NodeJS.Signals | number): boolean;
  once(event: "exit", listener: (code: number | null, signal: NodeJS.Signals | null) => void): this;
}

/** Dependencies injected into `runSupervisor` for spawning and monitoring processes. */
export interface SupervisorDependencies {
  readonly spawnProcess: (name: "api" | "worker") => SupervisedChild;
  readonly checkRedisAndWorker: () => Promise<{ redisOk: boolean; workerOk: boolean }>;
  readonly logger: {
    info(obj: Record<string, unknown>, msg: string): void;
    error(obj: Record<string, unknown>, msg: string): void;
  };
  readonly onExit: (code: number) => void;
  readonly heartbeatCheckMs?: number;
  readonly startupGraceMs?: number;
  readonly shutdownTimeoutMs?: number;
  readonly now?: () => number;
}

/** Handle returned by `runSupervisor` allowing signal-driven graceful shutdown. */
export interface SupervisorHandle {
  /** Stops both child processes gracefully and exits with `exitCode`. */
  shutdown(signal: string, exitCode?: number): Promise<void>;
  /** Stops monitoring timers without killing processes (for test teardown). */
  dispose(): void;
}

/** Waits for a child process to exit, force-killing it if `timeoutMs` elapses. */
function waitForChildExit(child: SupervisedChild, timeoutMs: number): Promise<void> {
  if (child.exitCode !== null) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish();
    }, timeoutMs);
    timer.unref();

    child.once("exit", finish);
    child.kill("SIGTERM");
  });
}

/**
 * Coordinates lifecycle of API and worker child processes:
 * - Exits non-zero if either process dies so Docker restarts the container.
 * - Kills a stalled worker whose heartbeat expires while Redis is reachable.
 * - Propagates SIGTERM/SIGINT cleanly within `shutdownTimeoutMs`.
 */
export function runSupervisor(deps: SupervisorDependencies): SupervisorHandle {
  const {
    spawnProcess,
    checkRedisAndWorker,
    logger,
    onExit,
    heartbeatCheckMs = SUPERVISOR_HEARTBEAT_CHECK_MS,
    startupGraceMs = SUPERVISOR_STARTUP_GRACE_MS,
    shutdownTimeoutMs = SUPERVISOR_SHUTDOWN_TIMEOUT_MS,
    now = () => Date.now(),
  } = deps;

  const startedAtMs = now();
  const apiChild = spawnProcess("api");
  const workerChild = spawnProcess("worker");

  let shuttingDown = false;
  let disposed = false;

  /** Stops both children gracefully and terminates the supervisor with `exitCode`. */
  async function shutdown(reason: string, exitCode = 0): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(heartbeatTimer);

    logger.info({ reason, exitCode }, "Supervisor stopping child processes");
    await Promise.all([
      waitForChildExit(apiChild, shutdownTimeoutMs),
      waitForChildExit(workerChild, shutdownTimeoutMs),
    ]);
    if (!disposed) {
      onExit(exitCode);
    }
  }

  apiChild.once("exit", (code, signal) => {
    if (shuttingDown || disposed) return;
    logger.error({ code, signal }, "API child process exited unexpectedly");
    void shutdown("api_exited", 1);
  });

  workerChild.once("exit", (code, signal) => {
    if (shuttingDown || disposed) return;
    logger.error({ code, signal }, "Worker child process exited unexpectedly");
    void shutdown("worker_exited", 1);
  });

  // Kill a stalled worker if Redis is reachable yet the worker heartbeat key is missing.
  const heartbeatTimer = setInterval(() => {
    if (shuttingDown || disposed) return;
    if (now() - startedAtMs < startupGraceMs) return;

    void checkRedisAndWorker()
      .then(({ redisOk, workerOk }) => {
        if (shuttingDown || disposed) return;
        if (redisOk && !workerOk) {
          logger.error(
            {},
            "Worker heartbeat missing while Redis is reachable; restarting container",
          );
          void shutdown("worker_heartbeat_missing", 1);
        }
      })
      .catch(() => {
        // Ignore transient probe failures; next tick re-checks.
      });
  }, heartbeatCheckMs);
  heartbeatTimer.unref();

  return {
    shutdown,
    dispose() {
      disposed = true;
      clearInterval(heartbeatTimer);
    },
  };
}

/** Spawns a sibling compiled Node entry point (`server.js` or `worker.js`). */
function spawnEntrypoint(currentDir: string, fileName: string): ChildProcess {
  const entryPath = path.resolve(currentDir, fileName);
  return spawn(process.execPath, [entryPath], {
    stdio: "inherit",
    env: process.env,
  });
}

/** Entry point when launched directly as `node dist/supervisor.js`. */
function main(): void {
  const config = parseEnv(process.env);
  const logger = createLogger(config);
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const redis: RedisClient = createRedisClient(
    config.REDIS_URL,
    Math.max(config.REDIS_TIMEOUT_MS, 500),
  );

  logger.info({}, "Starting URLNest container supervisor");

  const handle = runSupervisor({
    spawnProcess: (name) => spawnEntrypoint(currentDir, name === "api" ? "server.js" : "worker.js"),
    checkRedisAndWorker: async () => {
      const redisCheck = await redis.ping();
      if (redisCheck.status !== "ok") {
        return { redisOk: false, workerOk: true };
      }
      const workerCheck = await redis.checkWorkerHeartbeat();
      return {
        redisOk: true,
        workerOk: workerCheck.status !== "down",
      };
    },
    logger,
    onExit: (code) => {
      void redis.close().finally(() => {
        process.exit(code);
      });
    },
  });

  process.on("SIGTERM", () => {
    void handle.shutdown("SIGTERM", 0);
  });
  process.on("SIGINT", () => {
    void handle.shutdown("SIGINT", 0);
  });
}

// Run main only when executed as the process entry point (so tests can import runSupervisor safely).
const isDirectEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectEntry) {
  try {
    main();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exit(1);
  }
}
