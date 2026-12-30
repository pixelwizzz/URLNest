/**
 * User-Agent classification extracting browser name, device category, and bot status.
 */

import { isbot } from "isbot";
import UAParser from "ua-parser-js";
import type { DeviceType } from "@urlnest/shared";

/** Maximum browser label length matching `click_events.browser` (`varchar(64)`). */
const BROWSER_MAX_LENGTH = 64;

/** Parsed User-Agent attributes persisted on click events and rollups. */
export interface ParsedUserAgent {
  readonly browser: string;
  readonly device: DeviceType;
  readonly isBot: boolean;
}

/** Desktop OS families reported by `ua-parser-js` when `device.type` is undefined. */
const DESKTOP_OS_NAMES = new Set([
  "Windows",
  "Mac OS",
  "macOS",
  "Linux",
  "Ubuntu",
  "Debian",
  "Fedora",
  "Chromium OS",
  "Chrome OS",
  "FreeBSD",
  "OpenBSD",
]);

/** Maps `ua-parser-js` device/OS output to the canonical 4-value DeviceType enum. */
function classifyDevice(rawDeviceType: string | undefined, osName: string | undefined): DeviceType {
  if (rawDeviceType === "mobile") return "mobile";
  if (rawDeviceType === "tablet") return "tablet";
  if (rawDeviceType !== undefined) return "other";
  if (osName && DESKTOP_OS_NAMES.has(osName)) return "desktop";
  return "other";
}

/** Parses a truncated `User-Agent` string into `{ browser, device, isBot }`. */
export function parseUserAgent(userAgent: string): ParsedUserAgent {
  const trimmed = userAgent.trim();
  if (trimmed.length === 0) {
    return { browser: "Unknown", device: "other", isBot: false };
  }

  const botDetected = isbot(trimmed);
  const parser = new UAParser(trimmed);
  const browserName = parser.getBrowser().name?.trim();
  const deviceType = parser.getDevice().type;
  const osName = parser.getOS().name;

  const browser =
    browserName && browserName.length > 0
      ? browserName.slice(0, BROWSER_MAX_LENGTH)
      : botDetected
        ? "Bot"
        : "Unknown";

  const device =
    botDetected && deviceType === undefined ? "other" : classifyDevice(deviceType, osName);

  return {
    browser,
    device,
    isBot: botDetected,
  };
}
