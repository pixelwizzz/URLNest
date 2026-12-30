/**
 * Shared Redis Streams constants and Click Event v1 Zod contract
 * forming the sole boundary between the API publisher and analytics worker.
 */

import { z } from "zod";

/** Primary Redis Stream receiving click events from the redirect handler. */
export const CLICKS_STREAM_KEY = "urlnest:clicks";

/** Consumer group name used by the analytics worker. */
export const ANALYTICS_CONSUMER_GROUP = "analytics";

/** Dead-letter Redis Stream for invalid or repeatedly failing click events. */
export const CLICKS_DLQ_STREAM_KEY = "urlnest:clicks:dlq";

/** Approximate maximum stream length retained in Redis (`XADD ... MAXLEN ~`). */
export const CLICKS_STREAM_MAX_LEN = 100_000;

/** Idle duration (60 s) before pending messages are reclaimed via XAUTOCLAIM. */
export const WORKER_RECLAIM_IDLE_MS = 60_000;

/** Maximum delivery attempts before a message is moved to the dead-letter stream. */
export const WORKER_MAX_DELIVERIES = 5;

/** Maximum character length preserved for User-Agent strings in events. */
export const USER_AGENT_MAX_LENGTH = 512;

/** Maximum character length preserved for referrer hostnames. */
export const REFERRER_HOST_MAX_LENGTH = 255;

/** Device categories stored in click_events and daily_dimension_analytics. */
export const DeviceTypeSchema = z.enum(["desktop", "mobile", "tablet", "other"]);

/** Normalized device category type. */
export type DeviceType = z.infer<typeof DeviceTypeSchema>;

/** Version 1 click event emitted by the API and validated strictly by the worker. */
export const ClickEventV1Schema = z
  .object({
    eventId: z.string().uuid(),
    eventType: z.literal("url.clicked"),
    schemaVersion: z.literal(1),
    urlId: z.string().regex(/^\d+$/),
    shortCode: z.string().min(1).max(32),
    occurredAt: z.string().datetime(),
    userAgent: z.string().max(USER_AGENT_MAX_LENGTH),
    referrerHost: z.string().max(REFERRER_HOST_MAX_LENGTH).nullable(),
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable(),
    visitorHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .nullable(),
  })
  .strict();

/** Validated Click Event v1 payload. */
export type ClickEventV1 = z.infer<typeof ClickEventV1Schema>;
