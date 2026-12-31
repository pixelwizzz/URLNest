/**
 * Accessible SVG timeseries area+line chart with single-stop keyboard scrubbing
 * (ArrowLeft/ArrowRight), pointer scrubbing, and table alternative.
 */

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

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

/** Formats compact axis ticks without clipping 5+ digit totals. */
function formatAxisTick(value: number): string {
  if (value >= 10_000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return value.toLocaleString();
}

/** Renders daily UTC click volume with keyboard/pointer scrub readout and a table view toggle. */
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
  const svgRef = useRef<SVGSVGElement | null>(null);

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

  const width = 760;
  const height = 224;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 16;
  const padBottom = 34;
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

  /** Maps a pointer X coordinate in the SVG to the nearest daily point index. */
  function handlePointerUpdate(event: PointerEvent<SVGSVGElement>): void {
    if (!svgRef.current || points.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * width;
    const clampedRatio = Math.min(1, Math.max(0, (svgX - padLeft) / plotW));
    const idx = Math.round(clampedRatio * Math.max(0, points.length - 1));
    setActiveIndex(idx);
  }

  /** Supports single-stop keyboard scrubbing across daily points without a 90-stop trap. */
  function handleChartKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (points.length === 0) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((prev) => (prev === null ? 0 : Math.min(points.length - 1, prev + 1)));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((prev) => (prev === null ? points.length - 1 : Math.max(0, prev - 1)));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(points.length - 1);
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  }

  return (
    <section className="panel" aria-label={title}>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">{title}</h2>
          <span className="panel-meta tabular" aria-live="polite">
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
                <th scope="col">UTC date</th>
                <th scope="col" className="num-col">
                  Clicks
                </th>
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
        <div
          className="chart-scrub-box"
          tabIndex={0}
          role="slider"
          aria-label={`${title}: use Left and Right arrow keys to inspect daily click counts`}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, points.length - 1)}
          aria-valuenow={activeIndex ?? Math.max(0, points.length - 1)}
          aria-valuetext={
            inspected
              ? `${inspected.point.date}: ${inspected.point.clicks.toLocaleString()} clicks`
              : `${totalInRange.toLocaleString()} total clicks`
          }
          onKeyDown={handleChartKeyDown}
          onFocus={() => {
            if (activeIndex === null && points.length > 0) {
              setActiveIndex(points.length - 1);
            }
          }}
          onBlur={() => setActiveIndex(null)}
        >
          <svg
            ref={svgRef}
            className="chart-svg"
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
            onPointerMove={handlePointerUpdate}
            onPointerDown={handlePointerUpdate}
            onPointerLeave={() => setActiveIndex(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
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
                    fontSize="12"
                    fill="var(--text-muted)"
                    fontFamily="var(--font-mono)"
                  >
                    {formatAxisTick(val)}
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
                strokeWidth="2.4"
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
                  strokeWidth="1.2"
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
              const showLabel =
                index === 0 || index === coords.length - 1 || index % tickStep === 0;
              return showLabel ? (
                <text
                  key={c.point.date}
                  x={c.x}
                  y={height - 8}
                  textAnchor={
                    index === 0 ? "start" : index === coords.length - 1 ? "end" : "middle"
                  }
                  fontSize="12"
                  fill="var(--text-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {formatShortDate(c.point.date)}
                </text>
              ) : null;
            })}
          </svg>
        </div>
      )}
    </section>
  );
}
