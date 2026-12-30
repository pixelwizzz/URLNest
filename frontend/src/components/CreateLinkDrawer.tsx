/**
 * Slide-over right-hand inspector drawer for creating a short URL without leaving context.
 */

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { UrlObject } from "@urlnest/shared";
import { useCreateUrlMutation } from "../hooks/use-urlnest-data.js";
import { ApiClientError } from "../services/api-client.js";
import { CopyButton } from "./CopyButton.js";
import { RouteTrace } from "./RouteTrace.js";

/** Props accepted by CreateLinkDrawer. */
interface CreateLinkDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/** Converts a `datetime-local` input string into an ISO 8601 UTC string. */
function localDatetimeToIso(localValue: string): string | undefined {
  if (!localValue) return undefined;
  const parsed = new Date(localValue);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

/** Slide-over drawer for creating short URLs with instant copy and route preview. */
export function CreateLinkDrawer({ isOpen, onClose }: CreateLinkDrawerProps) {
  const [originalUrl, setOriginalUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [expiresLocal, setExpiresLocal] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<UrlObject | null>(null);

  const createMutation = useCreateUrlMutation();

  useEffect(() => {
    if (!isOpen) return;
    /** Closes the drawer when the user presses Escape. */
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  /** Resets drawer fields to create another link. */
  function resetForm(): void {
    setOriginalUrl("");
    setAlias("");
    setExpiresLocal("");
    setErrorMessage(null);
    setCreatedUrl(null);
  }

  /** Submits the new link payload to POST /api/v1/urls. */
  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    try {
      const expiresAt = localDatetimeToIso(expiresLocal);
      const created = await createMutation.mutateAsync({
        originalUrl: originalUrl.trim(),
        ...(alias.trim() ? { alias: alias.trim() } : {}),
        ...(expiresAt ? { expiresAt } : {}),
      });
      setCreatedUrl(created);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Could not create short link. Try again.");
      }
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-link-title"
      >
        <div className="drawer-header">
          <h2 id="create-link-title" className="panel-title" style={{ fontSize: 19 }}>
            {createdUrl ? "Link ready" : "Create short link"}
          </h2>
          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 34, padding: "4px 10px" }}
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {createdUrl ? (
          <div style={{ display: "grid", gap: 16 }}>
            <div className="alert-banner is-success">
              <div style={{ display: "grid", gap: 8, width: "100%" }}>
                <strong>Short URL created and ready to share</strong>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <span className="mono" style={{ fontSize: 14, wordBreak: "break-all" }}>
                    {createdUrl.shortUrl}
                  </span>
                  <CopyButton text={createdUrl.shortUrl} label="Copy link" />
                </div>
              </div>
            </div>

            <RouteTrace
              shortCode={createdUrl.shortCode}
              destinationUrl={createdUrl.originalUrl}
              status={createdUrl.status}
              expiresAt={createdUrl.expiresAt}
              mode="live"
            />

            <div className="toolbar-group" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn-secondary" onClick={resetForm}>
                Create another
              </button>
              <button type="button" className="ts-button" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              void handleSubmit(e);
            }}
            style={{ display: "grid", gap: 16 }}
          >
            {errorMessage && (
              <div className="alert-banner is-error" role="alert">
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="field-stack">
              <label className="field-label" htmlFor="new-original-url">
                Destination URL
              </label>
              <input
                id="new-original-url"
                className="input-control mono"
                type="url"
                required
                autoFocus
                placeholder="https://example.com/docs/launch"
                value={originalUrl}
                onChange={(e) => setOriginalUrl(e.target.value)}
              />
              <span className="field-hint">
                Must start with http:// or https:// (up to 2,048 characters).
              </span>
            </div>

            <div className="field-stack">
              <label className="field-label" htmlFor="new-alias">
                Custom alias (optional)
              </label>
              <input
                id="new-alias"
                className="input-control mono"
                type="text"
                placeholder="launch-2026"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
              />
              <span className="field-hint">
                Leave empty for a Base62 code. 3–32 chars (A-Z, a-z, 0-9, _ or -).
              </span>
            </div>

            <div className="field-stack">
              <label className="field-label" htmlFor="new-expiry">
                Expiration (optional)
              </label>
              <input
                id="new-expiry"
                className="input-control"
                type="datetime-local"
                value={expiresLocal}
                onChange={(e) => setExpiresLocal(e.target.value)}
              />
              <span className="field-hint">
                Expired links stop redirecting and return HTTP 410 Gone.
              </span>
            </div>

            <div className="toolbar-group" style={{ justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="ts-button" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Creating..." : "Create short link"}
              </button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}
