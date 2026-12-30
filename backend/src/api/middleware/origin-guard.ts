/**
 * Origin validation guard protecting state-changing endpoints against cross-origin submissions.
 */

import type { FastifyRequest } from "fastify";
import { CsrfInvalidError } from "@urlnest/shared";

/** Verifies that an incoming `Origin` header exactly matches `expectedOrigin`. */
export function assertMatchingOrigin(
  originHeader: string | string[] | undefined,
  expectedOrigin: string,
): void {
  const candidate = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (!candidate) {
    throw new CsrfInvalidError("Missing Origin header.");
  }

  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(candidate).origin;
  } catch {
    throw new CsrfInvalidError("Malformed Origin header.");
  }

  if (parsedOrigin !== expectedOrigin) {
    throw new CsrfInvalidError("Origin does not match PUBLIC_BASE_URL.");
  }
}

/** Creates a Fastify preHandler hook verifying the request Origin against `PUBLIC_BASE_URL`. */
export function createOriginGuard(publicBaseUrl: string) {
  const expectedOrigin = new URL(publicBaseUrl).origin;

  return function originGuard(
    request: FastifyRequest,
    _reply: unknown,
    done: (err?: Error) => void,
  ): void {
    try {
      assertMatchingOrigin(request.headers.origin, expectedOrigin);
      done();
    } catch (error: unknown) {
      done(error instanceof Error ? error : new CsrfInvalidError());
    }
  };
}
