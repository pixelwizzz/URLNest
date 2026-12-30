/**
 * Controller handling public `GET /:code` and `HEAD /:code` redirects,
 * publishing asynchronous click events on `GET` 302 responses only.
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import { VISITOR_COOKIE_NAME, type ClickEventPublisher } from "../../events/stream-publisher.js";
import type { UrlService } from "../../modules/urls/index.js";

/** Creates the redirect handler mapping resolution outcomes to 302, 404, or 410. */
export function createRedirectHandler(
  urlService: UrlService,
  clickPublisher?: ClickEventPublisher,
) {
  return async function handleRedirect(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    const rawCode = (request.params as { code?: unknown } | undefined)?.code;
    const shortCode = typeof rawCode === "string" ? rawCode : "";

    const resolution = await urlService.resolveRedirect(shortCode);

    if (resolution.outcome === "missing") {
      return reply.code(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Short link not found.",
          requestId: request.id,
        },
      });
    }

    if (resolution.outcome === "gone") {
      return reply.code(410).send({
        error: {
          code: "NOT_FOUND",
          message: "Short link is no longer active.",
          requestId: request.id,
        },
      });
    }

    // Publish click events on GET redirects only; HEAD requests redirect without counting.
    if (clickPublisher && request.method === "GET") {
      await clickPublisher.publishRedirectClick({
        urlId: resolution.urlId,
        shortCode,
        ip: request.ip,
        userAgentHeader: request.headers["user-agent"],
        refererHeader: request.headers.referer,
        existingVisitorCookie: request.cookies[VISITOR_COOKIE_NAME],
        setVisitorCookie: (name, value, options) => {
          reply.setCookie(name, value, options);
        },
      });
    }

    return reply
      .code(302)
      .header("Location", resolution.originalUrl)
      .header("Cache-Control", "private, no-store")
      .send();
  };
}
