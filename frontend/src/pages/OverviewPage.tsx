/**
 * Midnight Transit Operations Ledger (`/` and `/app`) prioritizing Action + Ledger first:
 * inline quick-shorten bar + active short links table lead the workspace, paired beside
 * the RouteTrace corridor, daily UTC click trend, breakdown panel, and recent click stream.
 */

import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { BookOpen, LogIn, Plus, SlidersHorizontal, X } from "lucide-react";
import type { UrlObject } from "@urlnest/shared";
import { BreakdownPanel } from "../components/BreakdownPanel.js";
import { CopyButton } from "../components/CopyButton.js";
import { RouteTrace } from "../components/RouteTrace.js";
import { StatusBadge } from "../components/StatusBadge.js";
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

/** Validates custom alias characters inline before submission. */
function validateQuickInputs(urlValue: string, aliasValue: string): string | null {
  try {
    const parsed = new URL(urlValue);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "Destination URL must start with http:// or https://.";
    }
  } catch {
    return "Enter a valid URL starting with http:// or https://.";
  }

  if (aliasValue && !/^[A-Za-z0-9_-]{3,32}$/.test(aliasValue)) {
    return "Custom alias must be 3–32 characters using letters, numbers, _ or -.";
  }

  return null;
}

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
    const trimmedAlias = quickAlias.trim();
    if (!trimmedUrl) return;

    const validationError = validateQuickInputs(trimmedUrl, trimmedAlias);
    if (validationError) {
      setQuickError(validationError);
      return;
    }

    try {
      const created = await createMutation.mutateAsync({
        originalUrl: trimmedUrl,
        ...(trimmedAlias ? { alias: trimmedAlias } : {}),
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
    <div className="overview-page">
      {!isAuthenticated && (
        <div className="preview-strip" role="status">
          <span>
            <strong>Preview mode:</strong> Synthetic telemetry active. Sign in to connect live
            PostgreSQL and Redis.
          </span>
          <div className="toolbar-group">
            <Link to="/docs" className="btn-secondary preview-action-btn">
              <BookOpen size={14} aria-hidden="true" />
              <span>Architecture docs</span>
            </Link>
            <Link to={authPath} className="btn-secondary preview-action-btn">
              <LogIn size={14} aria-hidden="true" />
              <span>{authPath === "/setup" ? "Complete setup" : "Admin sign in"}</span>
            </Link>
          </div>
        </div>
      )}

      <div className="page-header">
        <div>
          <h1 className="page-title">Operations Ledger</h1>
          <p className="page-subtitle tabular">
            {range.from} to {range.to} UTC · Redis cache-aside (50ms) and PostgreSQL 17
          </p>
        </div>

        <div className="overview-header-right">
          <dl className="kpi-inline-strip tabular" aria-label="Summary metrics">
            <div className="kpi-inline-item">
              <dt>Clicks ({days}d)</dt>
              <dd>
                {summary.isLoading
                  ? "—"
                  : summary.isError
                    ? "Error"
                    : (summary.data?.totalClicks ?? 0).toLocaleString()}
              </dd>
            </div>
            <div className="kpi-inline-item">
              <dt>Est. visitors</dt>
              <dd title="Estimated via keyed HMAC-SHA256 first-party cookie (no IPs stored)">
                {summary.isLoading
                  ? "—"
                  : summary.isError
                    ? "Error"
                    : summary.data?.uniqueVisitors === null
                      ? "Off"
                      : `${(summary.data?.uniqueVisitors ?? 0).toLocaleString()} est.`}
              </dd>
            </div>
            <div className="kpi-inline-item">
              <dt>Managed links</dt>
              <dd>
                {summary.isLoading
                  ? "—"
                  : summary.isError
                    ? "Error"
                    : (summary.data?.totalUrls ?? 0).toLocaleString()}
              </dd>
            </div>
          </dl>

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
        </div>
      </div>

      {summary.isError && (
        <div className="alert-banner is-error" role="alert" style={{ marginBottom: 18 }}>
          <span>Could not load summary metrics.</span>
          <button type="button" className="btn-secondary" onClick={() => void summary.refetch()}>
            Retry summary
          </button>
        </div>
      )}

      {/* Action-First Quick Shorten Bar */}
      <section className="panel quick-shorten-panel" aria-label="Quick create short link">
        <form
          className="hero-quick-shorten"
          noValidate
          onSubmit={(e) => {
            void handleQuickShorten(e);
          }}
        >
          <input
            className="input-control mono"
            type="url"
            required
            aria-label="Destination URL to shorten"
            aria-invalid={Boolean(quickError)}
            aria-describedby={quickError ? "quick-shorten-error" : undefined}
            placeholder="https://example.com/your-target-page"
            value={quickUrl}
            onChange={(e) => {
              setQuickUrl(e.target.value);
              if (quickError) setQuickError(null);
            }}
          />
          <input
            className="input-control mono"
            type="text"
            aria-label="Optional custom alias"
            aria-invalid={Boolean(quickError)}
            aria-describedby={quickError ? "quick-shorten-error" : undefined}
            placeholder="alias (optional)"
            value={quickAlias}
            onChange={(e) => {
              setQuickAlias(e.target.value);
              if (quickError) setQuickError(null);
            }}
          />
          <div className="quick-shorten-actions">
            <button type="submit" className="btn-primary" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Saving..." : "Shorten link"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={onOpenCreate}
              aria-label="Open full link drawer with expiration options"
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>Expiry</span>
            </button>
          </div>
        </form>

        {quickError && (
          <div
            id="quick-shorten-error"
            className="alert-banner is-error"
            role="alert"
            style={{ marginTop: 12 }}
          >
            <span>{quickError}</span>
          </div>
        )}

        {quickCreated && (
          <div className="alert-banner is-success" role="status" style={{ marginTop: 12 }}>
            <div className="quick-created-copy">
              <span>
                Created{" "}
                <Link
                  to={`/app/links/${quickCreated.id}`}
                  className="mono"
                  style={{ fontWeight: 700 }}
                >
                  /{quickCreated.shortCode}
                </Link>{" "}
                → <span className="mono">{quickCreated.shortUrl}</span>
              </span>
            </div>
            <div className="toolbar-group">
              <CopyButton text={quickCreated.shortUrl} label="Copy URL" />
              <button
                type="button"
                className="utility-btn"
                onClick={() => setQuickCreated(null)}
                aria-label="Dismiss created link notice"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Primary Workspace: Active Short Links Ledger (left) + RouteTrace & Trend (right) */}
      <div className="dashboard-action-grid">
        <section className="panel" aria-label="Active short links">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Active short links</h2>
              <span className="panel-meta">Top links in {days}d UTC window</span>
            </div>
            <Link to="/app/links" className="panel-link">
              All links →
            </Link>
          </div>

          {topUrls.isLoading ? (
            <div style={{ display: "grid", gap: 10 }}>
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="skeleton" style={{ height: 38, width: "100%" }} />
              ))}
            </div>
          ) : topUrls.isError ? (
            <div className="alert-banner is-error" role="alert">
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
                No links yet. Create your first short link above to start routing traffic.
              </p>
              <button type="button" className="btn-primary" onClick={onOpenCreate}>
                <Plus size={15} aria-hidden="true" />
                <span>Create first link</span>
              </button>
            </div>
          ) : (
            <div className="ledger-wrap">
              <table className="ledger-table ledger-responsive-table tabular">
                <thead>
                  <tr>
                    <th scope="col">Short code</th>
                    <th scope="col">Destination</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="num-col">
                      Clicks ({days}d)
                    </th>
                    <th scope="col" className="num-col">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(topUrls.data?.items ?? []).map((entry) => (
                    <tr key={entry.url.id}>
                      <td data-label="Short code">
                        <Link to={`/app/links/${entry.url.id}`} className="short-link-anchor">
                          /{entry.url.shortCode}
                        </Link>
                      </td>
                      <td data-label="Destination">
                        <div className="url-dest" title={entry.url.originalUrl}>
                          {entry.url.originalUrl}
                        </div>
                      </td>
                      <td data-label="Status">
                        <StatusBadge status={entry.url.status} />
                      </td>
                      <td data-label={`Clicks (${days}d)`} className="num-col">
                        {entry.clicks.toLocaleString()}
                      </td>
                      <td data-label="Action" className="num-col">
                        <CopyButton text={entry.url.shortUrl} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="stack-grid">
          {leadLink && (
            <div className="trace-block">
              <div className="trace-block-bar">
                <span className="panel-meta">
                  Live request path for{" "}
                  <span className="mono" style={{ fontWeight: 600 }}>
                    /{leadLink.shortCode}
                  </span>
                </span>
                {leadLink.status === "active" && (
                  <div
                    className="segmented"
                    role="group"
                    aria-label="Simulate route trace cache path"
                  >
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
                      Cache miss (PG)
                    </button>
                  </div>
                )}
              </div>
              <RouteTrace
                shortCode={leadLink.shortCode}
                destinationUrl={leadLink.originalUrl}
                status={leadLink.status}
                expiresAt={leadLink.expiresAt}
                mode={leadLink.status === "active" ? traceMode : "live"}
              />
            </div>
          )}

          <TimeseriesChart
            points={timeseries.data?.points ?? []}
            isLoading={timeseries.isLoading}
            errorMessage={timeseries.isError ? "Could not load daily click trend." : undefined}
            onRetry={() => void timeseries.refetch()}
          />
        </div>
      </div>

      {/* Secondary Workspace: Traffic Breakdown + Recent Click Stream */}
      <div className="dashboard-secondary-split">
        <BreakdownPanel from={range.from} to={range.to} />

        <section className="panel" aria-label="Recent activity">
          <div className="panel-head">
            <h2 className="panel-title">Recent click stream</h2>
            <span className="panel-meta">Human redirects only</span>
          </div>

          {recent.isLoading ? (
            <div className="skeleton" style={{ height: 140, width: "100%" }} />
          ) : recent.isError ? (
            <div className="alert-banner is-error" role="alert">
              <span>Could not load recent click stream.</span>
              <button type="button" className="btn-secondary" onClick={() => void recent.refetch()}>
                Retry
              </button>
            </div>
          ) : (recent.data?.items ?? []).length === 0 ? (
            <p className="panel-meta" style={{ margin: 0 }}>
              No recent clicks recorded in this period.
            </p>
          ) : (
            <div className="ledger-wrap">
              <table className="ledger-table ledger-responsive-table tabular">
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Device</th>
                    <th scope="col">Country</th>
                    <th scope="col" className="num-col">
                      UTC time
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(recent.data?.items ?? []).map((click, index) => (
                    <tr key={`${click.shortCode}-${click.clickedAt}-${index}`}>
                      <td data-label="Code">
                        <Link
                          to={`/app/links?search=${encodeURIComponent(click.shortCode)}`}
                          className="short-link-anchor"
                        >
                          /{click.shortCode}
                        </Link>
                      </td>
                      <td data-label="Device">{click.device}</td>
                      <td data-label="Country">{click.country ?? "unknown"}</td>
                      <td
                        data-label="UTC time"
                        className="num-col tabular"
                        style={{ whiteSpace: "nowrap" }}
                        title={click.clickedAt}
                      >
                        {click.clickedAt.slice(5, 16).replace("T", " ")} UTC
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
