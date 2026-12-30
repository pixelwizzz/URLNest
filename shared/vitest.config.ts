/**
 * Vitest configuration restricting test discovery to TypeScript source files.
 */

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
  },
});
