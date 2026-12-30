/**
 * Editorial Broadsheet Homepage Dashboard combining the asymmetric telemetry hero,
 * inline quick-shortener, interactive Route Trace, daily click ledger, dimension
 * breakdown switchboard, top links table, and recent human-click activity.
 */

import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, LogIn, Plus } from "lucide-react";
import type { UrlObject } from "@urlnest/shared";
import { BreakdownPanel } from "../components/BreakdownPanel.js";
import { CopyButton } from "../components/CopyButton.js";
import { RouteTrace } from "../components/RouteTrace.js";
import { TimeseriesChart } from "../components/TimeseriesChart.js";
import { useAuthSession, useSetupStatus } from "../hooks/use-auth.js";
import {
  getTrailingUtcRange,
  useAnalyticsRecent,
  useAnalyticsSummary,
  useAnalyticsTimeseries,
  useAnalyticsTopUrls,
  useCreateUrlMutation,
} from "../hooks/use-urlnest-data.js";
import { ApiClientError } from "../services/api-client.js";

/** Props accepted by OverviewPage. */
interface OverviewPageProps {
  readonly onOpenCreate: () => void;
}

const RANGES = [7, 30, 90] as const;

/** Renders the `/` URLNest operational dashboard. */
export function OverviewPage({ onOpenCreate }: OverviewPageProps) {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [quickUrl, setQuickUrl] = useState("");
  const [quickAlias, setQuickAlias] = useState("");
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickCreated, setQuickCreated] = useState<UrlObject | null>(null);
  const [traceMode, setTraceMode] = useState<"cache-hit" | "cache-miss">("cache-hit");

  const range = getTrailingUtcRange(days);
  const session = useAuthSession();
  const setupStatus = useSetupStatus();
  const isAuthenticated = Boolean(session.data);
  const authPath = setupStatus.data && !setupStatus.data.isSetUp ? "/setup" : "/login";

  const summary = useAnalyticsSummary(range.from, range.to);
  const timeseries = useAnalyticsTimeseries(range.from, range.to);
  const topUrls = useAnalyticsTopUrls(range.from, range.to, 6);
  const recent = useAnalyticsRecent(range.from, range.to, 6);
  const createMutation = useCreateUrlMutation();

  const leadLink = quickCreated ?? topUrls.data?.items[0]?.url;

  /** Creates a short URL directly from the homepage quick-shorten bar. */
  async function handleQuickShorten(event: FormEvent): Promise<void> {
    event.preventDefault();
    setQuickError(null);
    const trimmedUrl = quickUrl.trim();
    if (!trimmedUrl) return;

    try {
      const created = await createMutation.mutateAsync({
        originalUrl: trimmedUrl,
        ...(quickAlias.trim() ? { alias: quickAlias.trim() } : {}),
      });
      setQuickCreated(created);
      setQuickUrl("");
      setQuickAlias("");
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        setQuickError(error.message);
      } else {
        setQuickError("Could not create short link. Verify URL format (http/https).");
      }
    }
  }

  return (
    <div>
      {!isAuthenticated && (
        <div className="preview-strip" role="status">
          <span>
            <strong>Preview mode:</strong> Showing synthetic routing telemetry so you can explore
            the dashboard, test link creation, and trace hops. Sign in to connect live PostgreSQL
            and Redis state.
          </span>
          <div className="toolbar-group">
            <Link to="/docs" className="utility-btn">
              <BookOpen size={14} aria-hidden="true" />
              <span>Architecture docs</span>
            </Link>
            <Link
              to={authPath}
              className="ts-button"
              style={{ minHeight: 34, padding: "5px 12px" }}
            >
              <LogIn size={14} aria-hidden="true" />
              <span>{authPath === "/setup" ? "Complete setup" : "Admin sign in"}</span>
            </Link>
          </div>
        </div>
      )}

      <div className="page-header">
        <div>
          <h1 className="page-title">Routing Ledger</h1>
          <p className="page-subtitle mono">
            {range.from} → {range.to} UTC · Redis cache-aside + PostgreSQL
          </p>
        </div>

        <div className="toolbar-group">
          <div className="segmented" role="group" aria-label="Analytics date window">
            {RANGES.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={days === option}
                onClick={() => setDays(option)}
              >
                {option}d
              </button>
            ))}
          </div>

          <button type="button" className="btn-secondary" onClick={onOpenCreate}>
            <Plus size={15} aria-hidden="true" />
            <span>Full link drawer</span>
          </button>
        </div>
      </div>

      {/* Asymmetric Broadsheet Telemetry Hero */}
      <section className="broadsheet-hero tabular" aria-label="Telemetry summary and quick shorten">
        <div className="hero-lead-pane">
          <div className="hero-metric-row">
            <div>
              <span className="hero-label">Total human clicks ({days}d UTC)</span>
              {summary.isLoading ? (
                <div className="skeleton" style={{ height: 48, width: 170, marginTop: 6 }} />
              ) : (
                <div className="hero-figure">
                  {(summary.data?.totalClicks ?? 0).toLocaleString()}
                </div>
              )}
            </div>

            <div style={{ textAlign: "right" }}>
              <span className="hero-label">Pipeline guarantee</span>
              <div className="mono" style={{ fontSize: 12.5, fontWeight: 600, marginTop: 4 }}>
                At-least-once · Idempotent SQL
              </div>
            </div>
          </div>

          <form
            className="hero-quick-shorten"
            onSubmit={(e) => {
              void handleQuickShorten(e);
            }}
          >
            <input
              className="input-control mono"
              type="url"
              required
              aria-label="Destination URL to shorten"
              placeholder="https://example.com/your-target-page"
              value={quickUrl}
              onChange={(e) => setQuickUrl(e.target.value)}
            />
            <input
              className="input-control mono"
              type="text"
              aria-label="Optional custom alias"
              placeholder="alias (optional)"
              value={quickAlias}
              onChange={(e) => setQuickAlias(e.target.value)}
            />
            <button type="submit" className="ts-button" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Saving..." : "Shorten"}
            </button>
          </form>

          {quickError && (
            <div className="alert-banner is-error" role="alert">
              <span>{quickError}</span>
            </div>
          )}

          {quickCreated && (
            <div className="alert-banner is-success" role="status">
              <span className="mono" style={{ fontWeight: 600 }}>
                Created /{quickCreated.shortCode} → {quickCreated.shortUrl}
              </span>
              <CopyButton text={quickCreated.shortUrl} label="Copy URL" />
            </div>
          )}
        </div>

        <div className="hero-side-pane">
          <div className="side-ledger-row">
            <div>
              <div className="hero-label">Estimated unique visitors</div>
              <div className="field-hint">
                {summary.data?.uniqueVisitors === null
                  ? "Tracking off or outside retention"
                  : "Distinct cookie HMACs"}
              </div>
            </div>
            <div className="side-ledger-value">
              {summary.isLoading
                ? "—"
                : summary.data?.uniqueVisitors === null
                  ? "Off"
                  : `${(summary.data?.uniqueVisitors ?? 0).toLocaleString()}*`}
            </div>
          </div>

          <div className="side-ledger-row">
            <div>
              <div className="hero-label">Managed short links</div>
              <div className="field-hint">Base62 ≥ 100,000 + custom aliases</div>
            </div>
            <div className="side-ledger-value">
              {summary.isLoading ? "—" : (summary.data?.totalUrls ?? 0).toLocaleString()}
            </div>
          </div>

          <div className="side-ledger-row">
            <div>
              <div className="hero-label">Interactive architecture docs</div>
              <div className="field-hint">GSAP + diagram-design schematics</div>
            </div>
            <Link
              to="/docs"
              className="btn-secondary"
              style={{ minHeight: 34, padding: "4px 10px" }}
            >
              <span>Explore</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {summary.isError && (
        <div className="alert-banner is-error" style={{ marginBottom: 20 }}>
          <span>Could not load summary metrics.</span>
          <button type="button" className="btn-secondary" onClick={() => void summary.refetch()}>
            Retry summary
          </button>
        </div>
      )}

      {/* Live Route Trace Strip */}
      {leadLink && (
        <div style={{ marginBottom: 22 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
              marginBottom: 8,
            }}
          >
            <span className="panel-meta mono" style={{ fontSize: 12 }}>
              Inspecting live request path for /{leadLink.shortCode}
            </span>
            <div className="segmented" role="group" aria-label="Simulate route trace cache path">
              <button
                type="button"
                aria-pressed={traceMode === "cache-hit"}
                onClick={() => setTraceMode("cache-hit")}
              >
                Cache hit (302)
              </button>
              <button
                type="button"
                aria-pressed={traceMode === "cache-miss"}
                onClick={() => setTraceMode("cache-miss")}
              >
                Cache miss (PG → SET NX)
              </button>
            </div>
          </div>
          <RouteTrace
            shortCode={leadLink.shortCode}
            destinationUrl={leadLink.originalUrl}
            status={leadLink.status}
            expiresAt={leadLink.expiresAt}
            mode={traceMode}
          />
        </div>
      )}

      {/* Asymmetric Primary Canvas: Chart (1.85fr) + Breakdown (1fr) */}
      <div className="dashboard-primary-split">
        <TimeseriesChart
          points={timeseries.data?.points ?? []}
          isLoading={timeseries.isLoading}
          errorMessage={timeseries.isError ? "Could not load daily click trend." : undefined}
          onRetry={() => void timeseries.refetch()}
        />

        <BreakdownPanel from={range.from} to={range.to} />
      </div>

      {/* Asymmetric Secondary Canvas: Top Links (1.35fr) + Recent Activity (1fr) */}
      <div className="dashboard-secondary-split">
        <section className="panel" aria-label="Top links">
          <div className="panel-head">
            <h2 className="panel-title">Top short links</h2>
            <Link to="/app/links" className="panel-meta">
              Open full ledger →
            </Link>
          </div>

          {topUrls.isLoading ? (
            <div style={{ display: "grid", gap: 10 }}>
              {[1, 2, 3].map((row) => (
                <div key={row} className="skeleton" style={{ height: 34, width: "100%" }} />
              ))}
            </div>
          ) : topUrls.isError ? (
            <div className="alert-banner is-error">
              <span>Could not load top links.</span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void topUrls.refetch()}
              >
                Retry
              </button>
            </div>
          ) : (topUrls.data?.items ?? []).length === 0 ? (
            <div className="empty-state">
              <p className="panel-meta" style={{ margin: 0 }}>
                No links yet. Create your first short link to start routing traffic.
              </p>
              <button type="button" className="ts-button" onClick={onOpenCreate}>
                <Plus size={15} aria-hidden="true" />
                <span>Create first link</span>
              </button>
            </div>
          ) : (
            <div className="ledger-wrap">
              <table className="ledger-table tabular">
                <thead>
                  <tr>
                    <th>Short code</th>
                    <th>Destination</th>
                    <th className="num-col">Clicks ({days}d)</th>
                    <th className="num-col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(topUrls.data?.items ?? []).map((entry) => (
                    <tr key={entry.url.id}>
                      <td>
                        <Link to={`/app/links/${entry.url.id}`} className="short-link-anchor">
                          /{entry.url.shortCode}
                        </Link>
                      </td>
                      <td>
                        <div className="url-dest" title={entry.url.originalUrl}>
                          {entry.url.originalUrl}
                        </div>
                      </td>
                      <td className="num-col">{entry.clicks.toLocaleString()}</td>
                      <td className="num-col">
                        <CopyButton text={entry.url.shortUrl} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel" aria-label="Recent activity">
          <div className="panel-head">
            <h2 className="panel-title">Recent click stream</h2>
            <span className="panel-meta">Human redirects only</span>
          </div>

          {recent.isLoading ? (
            <div className="skeleton" style={{ height: 140, width: "100%" }} />
          ) : (recent.data?.items ?? []).length === 0 ? (
            <p className="panel-meta" style={{ margin: 0 }}>
              No recent clicks recorded in this period.
            </p>
          ) : (
            <div className="ledger-wrap">
              <table className="ledger-table tabular">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Device</th>
                    <th>Country</th>
                    <th className="num-col">UTC time</th>
                  </tr>
                </thead>
                <tbody>
                  {(recent.data?.items ?? []).map((click, index) => (
                    <tr key={`${click.shortCode}-${click.clickedAt}-${index}`}>
                      <td className="mono">/{click.shortCode}</td>
                      <td>{click.device}</td>
                      <td className="mono">{click.country ?? "unknown"}</td>
                      <td
                        className="num-col mono"
                        style={{ fontSize: 12, whiteSpace: "nowrap" }}
                        title={click.clickedAt}
                      >
                        {click.clickedAt.slice(5, 16).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
