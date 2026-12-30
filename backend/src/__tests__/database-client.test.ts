/**
 * Regression test ensuring PostgreSQL pool error events do not crash API or worker processes.
 */

import { describe, expect, it, vi } from "vitest";
import { createDatabaseClient } from "../database/client.js";

describe("createDatabaseClient pool error handling", () => {
  it("handles idle pool error events gracefully without crashing", async () => {
    const onPoolError = vi.fn();
    const client = createDatabaseClient(
      "postgres://urlnest:pass@127.0.0.1:5432/urlnest",
      onPoolError,
    );

    const emitted = new Error("terminating connection due to administrator command");
    expect(() => client.pool.emit("error", emitted)).not.toThrow();
    expect(onPoolError).toHaveBeenCalledWith(emitted);

    await client.close();
  });
});
