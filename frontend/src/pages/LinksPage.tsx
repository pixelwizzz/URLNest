/**
 * Links index view with URL-synced debounced search, status filtering, sort controls,
 * cursor pagination, post-delete confirmation, and quick copy/inspect actions.
 */

import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  LogIn,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { UrlStatus } from "@urlnest/shared";
import { CopyButton } from "../components/CopyButton.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { useAuthSession, useSetupStatus } from "../hooks/use-auth.js";
import { useUrlsList } from "../hooks/use-urlnest-data.js";

/** Supported sort modes for the links table. */
type SortKey = "newest" | "oldest" | "mostClicked";

/** Router state forwarded after link deletion. */
interface LinksLocationState {
  deletedCode?: string;
}

/** Validates status query param values. */
function parseStatusParam(raw: string | null): UrlStatus | "" {
  return raw === "active" || raw === "inactive" || raw === "expired" ? raw : "";
}

/** Validates sort query param values. */
function parseSortParam(raw: string | null): SortKey {
  return raw === "oldest" || raw === "mostClicked" ? raw : "newest";
}

/** Props accepted by LinksPage. */
interface LinksPageProps {
  readonly onOpenCreate: () => void;
}

/** Renders the searchable, filterable short-link inventory table. */
export function LinksPage({ onOpenCreate }: LinksPageProps) {
  const session = useAuthSession();
  const setupStatus = useSetupStatus();
  const isAuthenticated = Boolean(session.data);
  const authPath = setupStatus.data && !setupStatus.data.isSetUp ? "/setup" : "/login";

  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialQuery = searchParams.get("q") ?? "";
  const status = parseStatusParam(searchParams.get("status"));
  const sortKey = parseSortParam(searchParams.get("sort"));

  const [searchInput, setSearchInput] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [deletedBanner, setDeletedBanner] = useState<string | null>(() => {
    const state = location.state as LinksLocationState | null;
    return state?.deletedCode ?? null;
  });

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const trimmed = searchInput.trim();
      setDebouncedSearch(trimmed);
      setCursorStack([]);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (trimmed) {
            next.set("q", trimmed);
          } else {
            next.delete("q");
          }
          return next;
        },
        { replace: true },
      );
    }, 250);

    return () => window.clearTimeout(handle);
  }, [searchInput, setSearchParams]);

  const activeCursor = cursorStack[cursorStack.length - 1];
  const sort = sortKey === "mostClicked" ? "totalClicks" : "createdAt";
  const order = sortKey === "oldest" ? "asc" : "desc";

  const listQuery = useUrlsList({
    search: debouncedSearch || undefined,
    status: status || undefined,
    sort,
    order,
    cursor: activeCursor,
    limit: 20,
  });

  /** Updates a filter/sort query parameter and resets pagination. */
  function updateFilterParam(key: "status" | "sort", value: string): void {
    setCursorStack([]);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (!value || (key === "sort" && value === "newest")) {
          next.delete(key);
        } else {
          next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );
  }

  /** Clears search, status, and sort filters. */
  function resetFilters(): void {
    setSearchInput("");
    setDebouncedSearch("");
    setCursorStack([]);
    setSearchParams({}, { replace: true });
  }

  const items = listQuery.data?.items ?? [];
  const nextCursor = listQuery.data?.nextCursor ?? null;
  const hasFilters = Boolean(debouncedSearch || status || sortKey !== "newest");

  return (
    <div className="stack-grid">
      {!isAuthenticated && (
        <div className="preview-strip" role="status">
          <span>
            <strong>Preview mode:</strong> Showing synthetic sample links. Sign in to manage live
            PostgreSQL and Redis records.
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

      {deletedBanner && (
        <div className="alert-banner is-success" role="status">
          <span>
            Short link <span className="mono">/{deletedBanner}</span> deleted and invalidated in
            Redis.
          </span>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: "5px 10px", fontSize: "0.75rem" }}
            onClick={() => setDeletedBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="page-header">
        <div>
          <h1 className="page-title">Links</h1>
          <p className="page-subtitle">
            Search, inspect routing state, and manage active, expired, or paused short links.
          </p>
        </div>

        <span className="panel-meta tabular">
          {listQuery.isLoading
            ? "Loading records..."
            : `${items.length} ${items.length === 1 ? "link" : "links"} on page ${cursorStack.length + 1}`}
        </span>
      </div>

      <section className="panel" aria-label="Managed links table">
        <div className="filter-bar">
          <div className="search-wrap">
            <Search size={15} aria-hidden="true" />
            <input
              className="input-control"
              type="search"
              aria-label="Search links"
              placeholder="Filter by code or destination URL..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <select
            className="select-control"
            aria-label="Filter by status"
            value={status}
            onChange={(e) => updateFilterParam("status", e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Paused</option>
            <option value="expired">Expired</option>
          </select>

          <select
            className="select-control"
            aria-label="Sort links"
            value={sortKey}
            onChange={(e) => updateFilterParam("sort", e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="mostClicked">Most clicked</option>
            <option value="oldest">Oldest first</option>
          </select>

          {hasFilters && (
            <button type="button" className="btn-secondary" onClick={resetFilters}>
              <X size={14} aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {listQuery.isLoading ? (
          <div style={{ display: "grid", gap: 10 }}>
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="skeleton" style={{ height: 42, width: "100%" }} />
            ))}
          </div>
        ) : listQuery.isError ? (
          <div className="alert-banner is-error" role="alert">
            <span>Could not load short links.</span>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void listQuery.refetch()}
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <p className="panel-meta" style={{ margin: 0 }}>
              {debouncedSearch || status
                ? "No links match the active search or status filter."
                : "No links yet. Create your first short link."}
            </p>
            {debouncedSearch || status ? (
              <button type="button" className="btn-secondary" onClick={resetFilters}>
                <X size={14} aria-hidden="true" />
                <span>Reset filters</span>
              </button>
            ) : (
              <button type="button" className="ts-button" onClick={onOpenCreate}>
                <Plus size={15} aria-hidden="true" />
                <span>Create short link</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="ledger-wrap">
              <table className="ledger-table ledger-responsive-table tabular">
                <thead>
                  <tr>
                    <th scope="col">Short code</th>
                    <th scope="col">Destination</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="num-col">
                      Clicks
                    </th>
                    <th scope="col">Expires (UTC)</th>
                    <th scope="col">Created (UTC)</th>
                    <th scope="col" className="num-col">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td data-label="Short code">
                        <Link to={`/app/links/${item.id}`} className="short-link-anchor">
                          /{item.shortCode}
                        </Link>
                      </td>
                      <td data-label="Destination">
                        <div className="url-dest" title={item.originalUrl}>
                          {item.originalUrl}
                        </div>
                      </td>
                      <td data-label="Status">
                        <StatusBadge status={item.status} />
                      </td>
                      <td data-label="Clicks" className="num-col">
                        {item.totalClicks.toLocaleString()}
                      </td>
                      <td
                        data-label="Expires (UTC)"
                        className="mono"
                        style={{ fontSize: 12, color: "var(--text-muted)" }}
                      >
                        {item.expiresAt ? item.expiresAt.slice(0, 10) : "Never"}
                      </td>
                      <td
                        data-label="Created (UTC)"
                        className="mono"
                        style={{ fontSize: 12, color: "var(--text-muted)" }}
                      >
                        {item.createdAt.slice(0, 10)}
                      </td>
                      <td data-label="Actions" className="num-col">
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 8,
                            justifyContent: "flex-end",
                          }}
                        >
                          <CopyButton text={item.shortUrl} />
                          <a
                            href={item.shortUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="copy-chip link-external-chip"
                            title={`Open ${item.shortUrl}`}
                            aria-label={`Open ${item.shortUrl} in new tab`}
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(cursorStack.length > 0 || nextCursor !== null) && (
              <div
                className="toolbar-group"
                style={{ justifyContent: "space-between", marginTop: 16 }}
              >
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={cursorStack.length === 0}
                  onClick={() => setCursorStack((stack) => stack.slice(0, -1))}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Previous page</span>
                </button>

                <span className="panel-meta tabular">Page {cursorStack.length + 1}</span>

                <button
                  type="button"
                  className="btn-secondary"
                  disabled={nextCursor === null}
                  onClick={() => {
                    if (nextCursor) setCursorStack((stack) => [...stack, nextCursor]);
                  }}
                >
                  <span>Next page</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
