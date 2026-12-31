/**
 * Dimension breakdown switchboard (`Devices`, `Browsers`, `Referrers`, `Countries`)
 * with horizontal proportional bars, GeoIP unconfigured guidance, and table view toggle.
 */

import { useState } from "react";
import type { AnalyticsDimension } from "@urlnest/shared";
import { useAnalyticsBreakdown } from "../hooks/use-urlnest-data.js";

/** Props accepted by BreakdownPanel. */
interface BreakdownPanelProps {
  readonly from: string;
  readonly to: string;
  readonly urlId?: string | undefined;
}

const DIMENSIONS: Array<{ key: AnalyticsDimension; label: string }> = [
  { key: "device", label: "Devices" },
  { key: "browser", label: "Browsers" },
  { key: "referrer", label: "Referrers" },
  { key: "country", label: "Countries" },
];

/** Renders switchable dimension breakdowns using horizontal bars or an accessible table. */
export function BreakdownPanel({ from, to, urlId }: BreakdownPanelProps) {
  const [dimension, setDimension] = useState<AnalyticsDimension>("device");
  const [view, setView] = useState<"bars" | "table">("bars");
  const query = useAnalyticsBreakdown(dimension, from, to, urlId);

  const items = query.data?.items ?? [];
  const totalClicks = items.reduce((sum, item) => sum + item.clicks, 0);
  const maxItemClicks = Math.max(1, ...items.map((item) => item.clicks));

  const onlyUnknownCountries =
    dimension === "country" &&
    items.length > 0 &&
    items.every((item) => item.value.toLowerCase() === "unknown");

  const limit = view === "table" ? 10 : 8;
  const visibleItems = items.slice(0, limit);

  return (
    <section className="panel" aria-label="Traffic breakdown">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Breakdown</h2>
          {items.length > limit && (
            <span className="panel-meta">
              Showing top {limit} of {items.length}
            </span>
          )}
        </div>
        <div className="segmented" role="group" aria-label="Breakdown view mode">
          <button type="button" aria-pressed={view === "bars"} onClick={() => setView("bars")}>
            Bars
          </button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>
            Table
          </button>
        </div>
      </div>

      <div className="filter-bar" style={{ marginBottom: 14 }}>
        <div
          className="segmented segmented-full-mobile"
          role="group"
          aria-label="Breakdown dimension"
        >
          {DIMENSIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={dimension === item.key}
              onClick={() => setDimension(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {onlyUnknownCountries && (
        <div className="alert-banner is-warning" style={{ marginBottom: 12 }}>
          <span>
            GeoIP database is not configured (<code className="mono">GEOIP_DB_PATH</code>). Country
            lookups record as <code className="mono">unknown</code> without storing visitor IP
            addresses.
          </span>
        </div>
      )}

      {query.isLoading ? (
        <div style={{ display: "grid", gap: 10 }}>
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="skeleton" style={{ height: 24, width: "100%" }} />
          ))}
        </div>
      ) : query.isError ? (
        <div className="alert-banner is-error">
          <span>Could not load {dimension} breakdown.</span>
          <button type="button" className="btn-secondary" onClick={() => void query.refetch()}>
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="panel-meta" style={{ margin: "8px 0 0" }}>
          No {dimension} activity recorded in this window.
        </p>
      ) : view === "table" ? (
        <div className="ledger-wrap">
          <table className="ledger-table tabular">
            <thead>
              <tr>
                <th scope="col">Value</th>
                <th scope="col" className="num-col">
                  Clicks
                </th>
                <th scope="col" className="num-col">
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((item) => {
                const share =
                  totalClicks > 0 ? ((item.clicks / totalClicks) * 100).toFixed(1) : "0.0";
                return (
                  <tr key={item.value}>
                    <td className="mono">{item.value}</td>
                    <td className="num-col">{item.clicks.toLocaleString()}</td>
                    <td className="num-col">{share}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="breakdown-list tabular">
          {visibleItems.map((item) => {
            const barWidth = Math.max(4, Math.round((item.clicks / maxItemClicks) * 100));
            const share = totalClicks > 0 ? ((item.clicks / totalClicks) * 100).toFixed(1) : "0.0";
            return (
              <div key={item.value} className="breakdown-item">
                <div className="breakdown-row-head">
                  <span className="breakdown-label mono">{item.value}</span>
                  <span className="panel-meta">
                    {item.clicks.toLocaleString()} ({share}%)
                  </span>
                </div>
                <div className="breakdown-track" aria-hidden="true">
                  <div className="breakdown-fill" style={{ width: `${barWidth}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
