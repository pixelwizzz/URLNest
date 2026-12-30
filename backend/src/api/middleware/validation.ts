/**
 * Zod request parsing helper translating schema issues into ValidationError details.
 */

import type { z } from "zod";
import { ValidationError, type ErrorDetail } from "@urlnest/shared";

/** Parses untrusted input with a Zod schema and throws ValidationError on mismatch. */
export function parseRequestPayload<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details: ErrorDetail[] = result.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join(".") : "body",
      issue: issue.code,
    }));
    throw new ValidationError(
      result.error.issues[0]?.message ?? "Invalid request payload.",
      details,
    );
  }
  return result.data as z.output<TSchema>;
}
