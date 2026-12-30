/**
 * CLI script writing the generated OpenAPI 3.1 specification to `docs/openapi.json`.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildOpenApiSpec } from "../api/openapi.js";

/** Generates and writes `docs/openapi.json` from shared Zod schemas. */
async function main(): Promise<void> {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const outputPath = path.resolve(currentDir, "../../../docs/openapi.json");
  await mkdir(path.dirname(outputPath), { recursive: true });

  const spec = buildOpenApiSpec("http://localhost:3000");
  await writeFile(outputPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
}

void main();
