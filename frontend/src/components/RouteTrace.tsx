/**
 * Midnight Transit signature "Follow the request" RouteTrace corridor showing how a
 * short code resolves across Edge, Redis cache-aside (50ms), PostgreSQL, and 302/410.
 * Uses a connected transit corridor rail and station markers rather than nested cards.
 */

import { ArrowRight } from "lucide-react";
import type { UrlStatus } from "@urlnest/shared";

/** Props accepted by RouteTrace. */
interface RouteTraceProps {
  readonly shortCode: string;
  readonly destinationUrl: string;
  readonly status: UrlStatus;
  readonly expiresAt: string | null;
  readonly mode?: "live" | "cache-hit" | "cache-miss";
}

/** Formats destination URL concisely (`host/path`) for station 04 without multi-line wrapping. */
function summarizeTarget(urlString: string): string {
  try {
    const parsed = new URL(urlString);
    const full = `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
    return full.length > 34 ? `${full.slice(0, 31)}...` : full;
  } catch {
    return urlString.length > 34 ? `${urlString.slice(0, 31)}...` : urlString;
  }
}

/** Renders the 4-stage transit-corridor routing trace aligned to lifecycle state. */
export function RouteTrace({
  shortCode,
  destinationUrl,
  status,
  expiresAt,
  mode = "live",
}: RouteTraceProps) {
  const host = summarizeTarget(destinationUrl);
  const isBlocked = status !== "active";
  const isMiss = mode === "cache-miss";

  const lineTone = isBlocked
    ? status === "expired"
      ? "warning"
      : "danger"
    : isMiss
      ? "accent"
      : "success";

  const edgeTone = isBlocked ? "danger" : "accent";
  const redisTone = isBlocked
    ? status === "expired"
      ? "warning"
      : "danger"
    : isMiss
      ? "warning"
      : "success";
  const dbTone = isBlocked ? "muted" : isMiss ? "accent" : "muted";
  const destTone = isBlocked ? "danger" : "success";

  const responseSummary =
    status === "active"
      ? `302 Found → ${host}`
      : status === "expired"
        ? "410 Gone (expired)"
        : "410 Gone (inactive)";

  const redisNote = isMiss
    ? "Miss → SET NX 3600s"
    : expiresAt
      ? "Key TTL capped to expiry"
      : `urlnest:url:${shortCode}`;

  const stations: Array<{
    step: string;
    name: string;
    title: string;
    detail: string;
    isMonoDetail?: boolean;
    fullTitle?: string;
    tone: string;
    active: boolean;
  }> = [
    {
      step: "01",
      name: "Edge",
      title: `GET /${shortCode}`,
      detail: "HEAD skips click stream",
      tone: edgeTone,
      active: true,
    },
    {
      step: "02",
      name: "Redis (50ms)",
      title: isMiss ? "Cache miss" : "Cache-aside hit",
      detail: redisNote,
      isMonoDetail: !isMiss && !expiresAt,
      tone: redisTone,
      active: true,
    },
    {
      step: "03",
      name: "PostgreSQL 17",
      title: "Source of truth",
      detail: isMiss ? "SELECT + SET NX fill" : isBlocked ? "Not queried" : "Bypassed on hit",
      tone: dbTone,
      active: isMiss && !isBlocked,
    },
    {
      step: "04",
      name: "Response",
      title: status === "active" ? "HTTP 302 + XADD" : "HTTP 410 Gone",
      detail: status === "active" ? summarizeTarget(destinationUrl) : "Redirect blocked",
      isMonoDetail: status === "active",
      ...(status === "active" ? { fullTitle: destinationUrl } : {}),
      tone: destTone,
      active: true,
    },
  ];

  return (
    <section className="panel route-corridor" aria-label="Request route trace">
      <div className="panel-head" style={{ marginBottom: 6 }}>
        <h2 className="panel-title">Route trace</h2>
        <span className="route-corridor-summary">
          <span className="mono" style={{ whiteSpace: "nowrap", fontWeight: 600 }}>
            /{shortCode}
          </span>
          <ArrowRight size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{responseSummary}</span>
        </span>
      </div>
      <p className="field-hint" style={{ margin: 0 }}>
        {status === "active"
          ? "Active links serve HTTP 302 (no-store) and enqueue a click event to Redis Streams."
          : "Inactive and expired links return HTTP 410 Gone and never count clicks."}
      </p>

      <div className={`transit-track is-line-${lineTone}`} role="list" aria-label="Routing stages">
        {stations.map((station) => (
          <div
            key={station.step}
            role="listitem"
            className={`transit-station is-tone-${station.tone} ${station.active ? "is-active" : "is-bypassed"}`}
          >
            <div className="transit-rail-row" aria-hidden="true">
              <span className="transit-connector" />
              <span className="transit-interchange" />
              <span className="transit-connector" />
            </div>
            <div className="transit-station-body">
              <span className="trace-step tabular">
                {station.step} · {station.name}
              </span>
              <strong className="trace-title">{station.title}</strong>
              <span
                className={`trace-detail ${station.isMonoDetail ? "mono" : ""}`}
                title={station.fullTitle}
              >
                {station.detail}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
