/**
 * Click event builder and fail-fast Redis Stream publisher executed on `GET /:code`.
 * Ensures visitor IP addresses never enter Redis or logs.
 */

import { createHmac, randomUUID } from "node:crypto";
import {
  CLICKS_STREAM_KEY,
  CLICKS_STREAM_MAX_LEN,
  REFERRER_HOST_MAX_LENGTH,
  USER_AGENT_MAX_LENGTH,
  type ClickEventV1,
} from "@urlnest/shared";
import type { RedisClient } from "../cache/redis-client.js";
import type { GeoIpLookup } from "../modules/analytics/geoip.js";

/** First-party random visitor identifier cookie name. */
export const VISITOR_COOKIE_NAME = "un_vid";

/** Visitor cookie lifetime: 1 year in seconds. */
export const VISITOR_COOKIE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/** Cookie options forwarded to Fastify's `reply.setCookie` when issuing `un_vid`. */
export interface VisitorCookieOptions {
  readonly path: string;
  readonly httpOnly: boolean;
  readonly sameSite: "lax";
  readonly secure: boolean;
  readonly maxAge: number;
}

/** Input captured from an HTTP redirect request to construct a ClickEventV1. */
export interface PublishClickInput {
  readonly urlId: string;
  readonly shortCode: string;
  readonly ip: string;
  readonly userAgentHeader: string | string[] | undefined;
  readonly refererHeader: string | string[] | undefined;
  readonly existingVisitorCookie: string | undefined;
  readonly setVisitorCookie: (name: string, value: string, options: VisitorCookieOptions) => void;
}

/** Minimal logger subset for reporting dropped click events without coupling to Fastify. */
export interface PublisherLogger {
  warn(obj: Record<string, unknown>, message: string): void;
}

/** Dependencies injected into the click event publisher. */
export interface ClickEventPublisherOptions {
  readonly redis: RedisClient;
  readonly geoIp: GeoIpLookup;
  readonly visitorHashSecret: string;
  readonly visitorTracking: boolean;
  readonly cookieSecure: boolean;
  readonly logger?: PublisherLogger;
  readonly now?: () => number;
}

/** Public contract for publishing click events on active redirects. */
export interface ClickEventPublisher {
  /** Builds a privacy-preserving ClickEventV1 and appends it to `urlnest:clicks`. */
  publishRedirectClick(input: PublishClickInput): Promise<void>;
}

/** Safely extracts only the lowercase hostname from a `Referer` header. */
export function extractReferrerHost(rawHeader: string | string[] | undefined): string | null {
  const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!candidate) return null;

  try {
    const parsed = new URL(candidate.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (host.length === 0) return null;
    return host.slice(0, REFERRER_HOST_MAX_LENGTH);
  } catch {
    return null;
  }
}

/** Computes a keyed HMAC-SHA256 hex digest of a visitor cookie identifier. */
export function computeVisitorHash(secret: string, visitorId: string): string {
  return createHmac("sha256", secret).update(visitorId, "utf8").digest("hex");
}

/** Creates a fail-safe click event publisher for `GET /:code`. */
export function createClickEventPublisher(
  options: ClickEventPublisherOptions,
): ClickEventPublisher {
  const {
    redis,
    geoIp,
    visitorHashSecret,
    visitorTracking,
    cookieSecure,
    logger,
    now = () => Date.now(),
  } = options;

  return {
    async publishRedirectClick(input: PublishClickInput): Promise<void> {
      // Resolve country in memory and discard the raw IP immediately.
      const country = geoIp.lookupCountry(input.ip);

      // Compute or issue first-party visitor hash only when VISITOR_TRACKING=true.
      let visitorHash: string | null = null;
      if (visitorTracking) {
        const validExisting =
          input.existingVisitorCookie && /^[A-Za-z0-9_-]{16,128}$/.test(input.existingVisitorCookie)
            ? input.existingVisitorCookie
            : undefined;

        const visitorId = validExisting ?? randomUUID();
        if (!validExisting) {
          input.setVisitorCookie(VISITOR_COOKIE_NAME, visitorId, {
            path: "/",
            httpOnly: true,
            sameSite: "lax",
            secure: cookieSecure,
            maxAge: VISITOR_COOKIE_MAX_AGE_SECONDS,
          });
        }
        visitorHash = computeVisitorHash(visitorHashSecret, visitorId);
      }

      const rawUa = Array.isArray(input.userAgentHeader)
        ? (input.userAgentHeader[0] ?? "")
        : (input.userAgentHeader ?? "");

      const event: ClickEventV1 = {
        eventId: randomUUID(),
        eventType: "url.clicked",
        schemaVersion: 1,
        urlId: input.urlId,
        shortCode: input.shortCode,
        occurredAt: new Date(now()).toISOString(),
        userAgent: rawUa.slice(0, USER_AGENT_MAX_LENGTH),
        referrerHost: extractReferrerHost(input.refererHeader),
        country,
        visitorHash,
      };

      try {
        await redis.xaddBounded(CLICKS_STREAM_KEY, CLICKS_STREAM_MAX_LEN, {
          payload: JSON.stringify(event),
        });
      } catch (error: unknown) {
        // Redirects must still succeed even if Redis is down or times out.
        logger?.warn(
          {
            event: "analytics.event_dropped",
            shortCode: input.shortCode,
            reason: error instanceof Error ? error.message : "redis error",
          },
          "Failed to publish click event to Redis Stream",
        );
      }
    },
  };
}
