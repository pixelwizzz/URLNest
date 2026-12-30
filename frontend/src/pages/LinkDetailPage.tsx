/**
 * Link detail workspace showing the live Route Trace, editing controls,
 * soft-delete confirmation, and per-link analytics timeseries + breakdowns.
 */

import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Trash2 } from "lucide-react";
import { BreakdownPanel } from "../components/BreakdownPanel.js";
import { CopyButton } from "../components/CopyButton.js";
import { RouteTrace } from "../components/RouteTrace.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { TimeseriesChart } from "../components/TimeseriesChart.js";
import {
  getTrailingUtcRange,
  useAnalyticsTimeseries,
  useDeleteUrlMutation,
  useUpdateUrlMutation,
  useUrlDetail,
} from "../hooks/use-urlnest-data.js";
import { ApiClientError } from "../services/api-client.js";

/** Converts an ISO UTC timestamp into a `datetime-local` input value. */
function isoToLocalDatetime(isoString: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

/** Renders the Link Detail inspection and management screen. */
export function LinkDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const range = getTrailingUtcRange(30);

  const urlQuery = useUrlDetail(id);
  const timeseries = useAnalyticsTimeseries(range.from, range.to, id);
  const updateMutation = useUpdateUrlMutation(id);
  const deleteMutation = useDeleteUrlMutation();

  const [originalUrl, setOriginalUrl] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [expiresLocal, setExpiresLocal] = useState("");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [cacheWarning, setCacheWarning] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const link = urlQuery.data;

  useEffect(() => {
    if (!link) return;
    setOriginalUrl(link.originalUrl);
    setIsActive(link.status !== "inactive");
    setExpiresLocal(isoToLocalDatetime(link.expiresAt));
  }, [link]);

  if (urlQuery.isLoading) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="skeleton" style={{ height: 40, width: 280 }} />
        <div className="skeleton" style={{ height: 140, width: "100%" }} />
        <div className="skeleton" style={{ height: 240, width: "100%" }} />
      </div>
    );
  }

  if (urlQuery.isError || !link) {
    return (
      <div style={{ display: "grid", gap: 14 }}>
        <Link to="/app/links" className="btn-secondary" style={{ width: "fit-content" }}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Back to Links</span>
        </Link>
        <div className="alert-banner is-error">
          <span>This short link could not be loaded or has been deleted.</span>
        </div>
      </div>
    );
  }

  /** Persists edits to destination URL, status, and expiration. */
  async function handleSave(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSaveMessage(null);
    setCacheWarning(null);
    setErrorMessage(null);

    try {
      const expiresAt = expiresLocal ? new Date(expiresLocal).toISOString() : null;
      const updated = await updateMutation.mutateAsync({
        originalUrl: originalUrl.trim(),
        isActive,
        expiresAt,
      });
      setSaveMessage("Changes saved and Redis cache invalidated.");
      if (updated.warning) {
        setCacheWarning(updated.warning);
      }
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Could not save changes.");
      }
    }
  }

  /** Soft-deletes the short link and returns to the Links list. */
  async function handleDelete(): Promise<void> {
    try {
      await deleteMutation.mutateAsync(id);
      void navigate("/app/links", { replace: true });
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : "Could not delete this link.",
      );
    }
  }

  return (
    <div className="stack-grid">
      <div>
        <Link
          to="/app/links"
          className="panel-meta"
          style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 10 }}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>All links</span>
        </Link>

        <div className="page-header" style={{ marginBottom: 0 }}>
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 className="page-title mono">/{link.shortCode}</h1>
              <StatusBadge status={link.status} />
              <span className="panel-meta tabular">
                {link.totalClicks.toLocaleString()} all-time clicks
              </span>
            </div>
            <span className="mono panel-meta">{link.shortUrl}</span>
          </div>

          <div className="toolbar-group">
            <CopyButton text={link.shortUrl} label="Copy short URL" />
            <a href={link.shortUrl} target="_blank" rel="noreferrer" className="btn-secondary">
              <ExternalLink size={15} aria-hidden="true" />
              <span>Test redirect</span>
            </a>
          </div>
        </div>
      </div>

      <RouteTrace
        shortCode={link.shortCode}
        destinationUrl={link.originalUrl}
        status={link.status}
        expiresAt={link.expiresAt}
      />

      <div className="overview-split" style={{ marginTop: 0 }}>
        <TimeseriesChart
          points={timeseries.data?.points ?? []}
          isLoading={timeseries.isLoading}
          errorMessage={timeseries.isError ? "Could not load link trend." : undefined}
          onRetry={() => void timeseries.refetch()}
          title="Link clicks (last 30 UTC days)"
        />

        <section className="panel" aria-label="Edit link settings">
          <div className="panel-head">
            <h2 className="panel-title">Configuration</h2>
            <span className="panel-meta mono">ID {link.id}</span>
          </div>

          {saveMessage && (
            <div className="alert-banner is-success" style={{ marginBottom: 14 }}>
              <span>{saveMessage}</span>
            </div>
          )}
          {cacheWarning && (
            <div className="alert-banner is-warning" style={{ marginBottom: 14 }}>
              <span>{cacheWarning}</span>
            </div>
          )}
          {errorMessage && (
            <div className="alert-banner is-error" style={{ marginBottom: 14 }}>
              <span>{errorMessage}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              void handleSave(e);
            }}
            style={{ display: "grid", gap: 14 }}
          >
            <div className="field-stack">
              <label className="field-label" htmlFor="edit-original-url">
                Destination URL
              </label>
              <input
                id="edit-original-url"
                className="input-control mono"
                type="url"
                required
                value={originalUrl}
                onChange={(e) => setOriginalUrl(e.target.value)}
              />
            </div>

            <div className="field-stack">
              <label className="field-label" htmlFor="edit-status">
                Routing state
              </label>
              <select
                id="edit-status"
                className="select-control"
                value={isActive ? "active" : "inactive"}
                onChange={(e) => setIsActive(e.target.value === "active")}
              >
                <option value="active">Active (returns 302 redirect)</option>
                <option value="inactive">Paused (returns 410 Gone)</option>
              </select>
            </div>

            <div className="field-stack">
              <label className="field-label" htmlFor="edit-expiry">
                Expiration
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  id="edit-expiry"
                  className="input-control"
                  style={{ flex: 1 }}
                  type="datetime-local"
                  value={expiresLocal}
                  onChange={(e) => setExpiresLocal(e.target.value)}
                />
                {expiresLocal && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setExpiresLocal("")}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
                marginTop: 6,
                paddingTop: 14,
                borderTop: "1px solid var(--border)",
              }}
            >
              {confirmDelete ? (
                <div className="toolbar-group">
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={deleteMutation.isPending}
                    onClick={() => void handleDelete()}
                  >
                    {deleteMutation.isPending ? "Deleting..." : "Confirm delete"}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Delete link</span>
                </button>
              )}

              <button type="submit" className="ts-button" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </section>
      </div>

      <BreakdownPanel from={range.from} to={range.to} urlId={id} />
    </div>
  );
}
