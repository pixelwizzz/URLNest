/**
 * Drizzle Kit configuration for generating forward-only PostgreSQL migrations.
 */

import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/database/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  strict: true,
});
