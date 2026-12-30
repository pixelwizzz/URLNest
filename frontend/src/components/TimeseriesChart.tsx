/**
 * Accessible SVG timeseries area+line chart with crosshair inspection and table alternative.
 */

import { useId, useState } from "react";

/** Single UTC date click point. */
export interface TimeseriesPoint {
  readonly date: string;
  readonly clicks: number;
}

/** Props accepted by TimeseriesChart. */
interface TimeseriesChartProps {
  readonly points: TimeseriesPoint[];
  readonly isLoading: boolean;
  readonly errorMessage?: string | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly title?: string;
}

/** Formats YYYY-MM-DD concisely as `Dec 29`. */
function formatShortDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00.000Z`);
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Renders daily UTC click volume with interactive hover/focus readout and a table view toggle. */
export function TimeseriesChart({
  points,
  isLoading,
  errorMessage,
  onRetry,
  title = "Clicks over time (UTC)",
}: TimeseriesChartProps) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const gradientId = useId();

  if (isLoading) {
    return (
      <section className="panel" aria-label={title}>
        <div className="panel-head">
          <h2 className="panel-title">{title}</h2>
        </div>
        <div className="skeleton" style={{ height: 220, width: "100%" }} />
      </section>
    );
  }

  if (errorMessage) {
    return (
      <section className="panel" aria-label={title}>
        <div className="panel-head">
          <h2 className="panel-title">{title}</h2>
        </div>
        <div className="alert-banner is-error">
          <span>{errorMessage}</span>
          {onRetry && (
            <button type="button" className="btn-secondary" onClick={onRetry}>
              Retry chart
            </button>
          )}
        </div>
      </section>
    );
  }

  const maxClicks = Math.max(1, ...points.map((p) => p.clicks));
  const totalInRange = points.reduce((acc, p) => acc + p.clicks, 0);

  // SVG coordinate box (responsive via viewBox).
  const width = 760;
  const height = 224;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 16;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const coords = points.map((point, index) => {
    const x =
      points.length <= 1 ? padLeft + plotW / 2 : padLeft + (index / (points.length - 1)) * plotW;
    const y = padTop + plotH - (point.clicks / maxClicks) * plotH;
    return { x, y, point };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const firstCoord = coords[0];
  const lastCoord = coords[coords.length - 1];
  const areaPath =
    firstCoord && lastCoord
      ? `${linePath} L ${lastCoord.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${firstCoord.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const inspected = activeIndex !== null ? coords[activeIndex] : undefined;
  const tickStep = Math.max(1, Math.floor(points.length / 5));

  return (
    <section className="panel" aria-label={title}>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">{title}</h2>
          <span className="panel-meta tabular">
            {inspected
              ? `${inspected.point.date}: ${inspected.point.clicks.toLocaleString()} clicks`
              : `${totalInRange.toLocaleString()} clicks across ${points.length} UTC days`}
          </span>
        </div>

        <div className="segmented" role="group" aria-label="Chart view mode">
          <button type="button" aria-pressed={view === "chart"} onClick={() => setView("chart")}>
            Chart
          </button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>
            Table
          </button>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="empty-state">
          <p className="panel-meta" style={{ margin: 0 }}>
            No click data recorded for this range yet.
          </p>
        </div>
      ) : view === "table" ? (
        <div className="ledger-wrap" style={{ maxHeight: 260, overflowY: "auto" }}>
          <table className="ledger-table tabular">
            <thead>
              <tr>
                <th>UTC date</th>
                <th className="num-col">Clicks</th>
              </tr>
            </thead>
            <tbody>
              {points
                .slice()
                .reverse()
                .map((p) => (
                  <tr key={p.date}>
                    <td className="mono">{p.date}</td>
                    <td className="num-col">{p.clicks.toLocaleString()}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <svg
          className="chart-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${title}: ${totalInRange.toLocaleString()} total clicks`}
          onMouseLeave={() => setActiveIndex(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((fraction) => {
            const y = padTop + plotH * (1 - fraction);
            const val = Math.round(maxClicks * fraction);
            return (
              <g key={fraction}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={fraction === 0 ? undefined : "3 4"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="var(--text-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {inspected && (
            <g>
              <line
                x1={inspected.x}
                x2={inspected.x}
                y1={padTop}
                y2={padTop + plotH}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              <circle
                cx={inspected.x}
                cy={inspected.y}
                r="4.5"
                fill="var(--accent)"
                stroke="var(--surface)"
                strokeWidth="2"
              />
            </g>
          )}

          {coords.map((c, index) => {
            const showLabel = index === 0 || index === coords.length - 1 || index % tickStep === 0;
            const slotW = coords.length > 1 ? plotW / (coords.length - 1) : plotW;
            return (
              <g key={c.point.date}>
                {showLabel && (
                  <text
                    x={c.x}
                    y={height - 6}
                    textAnchor={
                      index === 0 ? "start" : index === coords.length - 1 ? "end" : "middle"
                    }
                    fontSize="11"
                    fill="var(--text-muted)"
                    fontFamily="var(--font-mono)"
                  >
                    {formatShortDate(c.point.date)}
                  </text>
                )}
                <rect
                  x={c.x - slotW / 2}
                  y={padTop}
                  width={Math.max(slotW, 8)}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  role="button"
                  aria-label={`${c.point.date}: ${c.point.clicks} clicks`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onFocus={() => setActiveIndex(index)}
                />
              </g>
            );
          })}
        </svg>
      )}
    </section>
  );
}
