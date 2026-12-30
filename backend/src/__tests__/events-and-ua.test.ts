/**
 * Unit tests for ClickEventV1 schema privacy, referrer host extraction, HMAC hashing, and UA parsing.
 */

import { describe, expect, it } from "vitest";
import { ClickEventV1Schema } from "@urlnest/shared";
import { computeVisitorHash, extractReferrerHost } from "../events/stream-publisher.js";
import { parseUserAgent } from "../modules/analytics/index.js";

describe("ClickEventV1 contract and privacy helpers", () => {
  it("accepts valid v1 events and rejects unknown fields like ip", () => {
    const valid = {
      eventId: "0f8b6c1e-2d4a-4c59-9d0a-6a1f2b3c4d5e",
      eventType: "url.clicked",
      schemaVersion: 1,
      urlId: "100000",
      shortCode: "Q0u",
      occurredAt: "2026-12-29T10:30:00.000Z",
      userAgent: "Mozilla/5.0",
      referrerHost: "example.com",
      country: "IN",
      visitorHash: "a".repeat(64),
    };

    expect(ClickEventV1Schema.safeParse(valid).success).toBe(true);
    expect(ClickEventV1Schema.safeParse({ ...valid, ip: "203.0.113.10" }).success).toBe(false);
  });

  it("extracts only lowercase hostname from Referer headers", () => {
    expect(extractReferrerHost("https://Blog.Example.COM/post?secret=1")).toBe("blog.example.com");
    expect(extractReferrerHost("http://news.ycombinator.com/")).toBe("news.ycombinator.com");
    expect(extractReferrerHost("javascript:alert(1)")).toBeNull();
    expect(extractReferrerHost("not a url")).toBeNull();
    expect(extractReferrerHost(undefined)).toBeNull();
  });

  it("computes deterministic keyed HMAC-SHA256 visitor hashes", () => {
    const hash1 = computeVisitorHash("secret-one", "visitor-abc");
    const hash2 = computeVisitorHash("secret-one", "visitor-abc");
    const hashDifferentSecret = computeVisitorHash("secret-two", "visitor-abc");

    expect(hash1).toMatch(/^[a-f0-9]{64}$/);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hashDifferentSecret);
  });
});

describe("parseUserAgent", () => {
  it("classifies desktop, mobile, tablet, bot, and empty user agents", () => {
    const desktop = parseUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    );
    expect(desktop.device).toBe("desktop");
    expect(desktop.browser).toBe("Chrome");
    expect(desktop.isBot).toBe(false);

    const mobile = parseUserAgent(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    );
    expect(mobile.device).toBe("mobile");
    expect(mobile.isBot).toBe(false);

    const tablet = parseUserAgent(
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    );
    expect(tablet.device).toBe("tablet");
    expect(tablet.isBot).toBe(false);

    const bot = parseUserAgent(
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    );
    expect(bot.isBot).toBe(true);

    const empty = parseUserAgent("");
    expect(empty).toEqual({ browser: "Unknown", device: "other", isBot: false });
  });
});
