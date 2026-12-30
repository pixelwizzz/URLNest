/**
 * Signature "Follow the request" Route Trace diagram illustrating how a short code
 * resolves through the Edge, Redis cache-aside layer, PostgreSQL, and 302 destination.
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

/** Formats destination hostname concisely for trace node labels. */
function summarizeHost(urlString: string): string {
  try {
    return new URL(urlString).host;
  } catch {
    return urlString;
  }
}

/** Renders the 4-stage routing trace aligned to the link's current lifecycle state. */
export function RouteTrace({
  shortCode,
  destinationUrl,
  status,
  expiresAt,
  mode = "live",
}: RouteTraceProps) {
  const host = summarizeHost(destinationUrl);
  const isBlocked = status !== "active";
  const isMiss = mode === "cache-miss";

  const edgeClass = isBlocked ? "is-lit-danger" : "is-lit-accent";
  const redisClass = isBlocked
    ? status === "expired"
      ? "is-lit-warn"
      : "is-lit-danger"
    : isMiss
      ? "is-lit-warn"
      : "is-lit-active";
  const dbClass = isBlocked ? "" : isMiss ? "is-lit-accent" : "";
  const destClass = isBlocked ? "is-lit-danger" : "is-lit-active";

  const responseSummary =
    status === "active"
      ? "302 Found → " + host
      : status === "expired"
        ? "410 Gone (expired)"
        : "410 Gone (inactive)";

  const redisNote = isMiss
    ? "Miss → SET NX 3600s"
    : expiresAt
      ? `Key ttl <= expiry`
      : "urlnest:url:" + shortCode;

  return (
    <section className="route-trace-card" aria-label="Request route trace">
      <div className="panel-head" style={{ marginBottom: 4 }}>
        <h2 className="panel-title">Route trace</h2>
        <span
          className="panel-meta mono"
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          <span>/{shortCode}</span>
          <ArrowRight size={13} aria-hidden="true" />
          <span>{responseSummary}</span>
        </span>
      </div>
      <p className="field-hint" style={{ margin: 0 }}>
        {status === "active"
          ? "Active links serve HTTP 302 with Cache-Control: private, no-store and queue a click event to Redis Streams."
          : "Inactive and expired links return HTTP 410 Gone and never count clicks."}
      </p>

      <div className="route-trace-nodes">
        <div className={`trace-node ${edgeClass}`}>
          <span className="trace-step">1. Edge</span>
          <span className="trace-title">GET /{shortCode}</span>
          <span className="trace-detail">HEAD skips stream</span>
        </div>

        <div className={`trace-node ${redisClass}`}>
          <span className="trace-step">2. Redis cache (50ms)</span>
          <span className="trace-title">{isMiss ? "Cache miss" : "Cache-aside"}</span>
          <span className="trace-detail" title={redisNote}>
            {redisNote}
          </span>
        </div>

        <div className={`trace-node ${dbClass}`}>
          <span className="trace-step">3. PostgreSQL</span>
          <span className="trace-title">Source of truth</span>
          <span className="trace-detail">{isMiss ? "SELECT + SET NX" : "Fallback on miss"}</span>
        </div>

        <div className={`trace-node ${destClass}`}>
          <span className="trace-step">4. Response</span>
          <span className="trace-title">
            {status === "active" ? "HTTP 302 + XADD" : "HTTP 410 Gone"}
          </span>
          <span className="trace-detail" title={status === "active" ? destinationUrl : undefined}>
            {status === "active" ? destinationUrl : "Redirect blocked"}
          </span>
        </div>
      </div>
    </section>
  );
}
