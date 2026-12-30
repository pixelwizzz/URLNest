/**
 * Searchable, filterable, cursor-paginated Links ledger screen.
 */

import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, ExternalLink, Plus, Search } from "lucide-react";
import type { UrlStatus } from "@urlnest/shared";
import { CopyButton } from "../components/CopyButton.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { useUrlsList } from "../hooks/use-urlnest-data.js";

/** Props accepted by LinksPage. */
interface LinksPageProps {
  readonly onOpenCreate: () => void;
}

/** Renders the full short links management table with keyset cursor pagination. */
export function LinksPage({ onOpenCreate }: LinksPageProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<UrlStatus | "">("");
  const [sortKey, setSortKey] = useState<"newest" | "oldest" | "mostClicked">("newest");
  const [cursorStack, setCursorStack] = useState<string[]>([]);

  const activeCursor = cursorStack[cursorStack.length - 1];
  const sort = sortKey === "mostClicked" ? "totalClicks" : "createdAt";
  const order = sortKey === "oldest" ? "asc" : "desc";

  const listQuery = useUrlsList({
    search: search.trim() || undefined,
    status: status || undefined,
    sort,
    order,
    cursor: activeCursor,
    limit: 20,
  });

  /** Clears cursor history whenever search, status, or sort criteria change. */
  function resetPagination(): void {
    setCursorStack([]);
  }

  const items = listQuery.data?.items ?? [];
  const nextCursor = listQuery.data?.nextCursor ?? null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Links</h1>
          <p className="page-subtitle">
            Search short codes or destination URLs, inspect route traces, and manage lifecycle.
          </p>
        </div>

        <button type="button" className="ts-button" onClick={onOpenCreate}>
          <Plus size={16} aria-hidden="true" />
          <span>New link</span>
        </button>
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
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPagination();
              }}
            />
          </div>

          <select
            className="select-control"
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as UrlStatus | "");
              resetPagination();
            }}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="expired">Expired</option>
          </select>

          <select
            className="select-control"
            aria-label="Sort links"
            value={sortKey}
            onChange={(e) => {
              setSortKey(e.target.value as "newest" | "oldest" | "mostClicked");
              resetPagination();
            }}
          >
            <option value="newest">Newest first</option>
            <option value="mostClicked">Most clicked</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>

        {listQuery.isLoading ? (
          <div style={{ display: "grid", gap: 10 }}>
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="skeleton" style={{ height: 42, width: "100%" }} />
            ))}
          </div>
        ) : listQuery.isError ? (
          <div className="alert-banner is-error">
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
              {search || status
                ? "No links match the active search or status filter."
                : "No links yet. Create your first short link."}
            </p>
            {!search && !status && (
              <button type="button" className="ts-button" onClick={onOpenCreate}>
                <Plus size={15} aria-hidden="true" />
                <span>Create short link</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="ledger-wrap">
              <table className="ledger-table tabular">
                <thead>
                  <tr>
                    <th>Short code</th>
                    <th>Destination</th>
                    <th>Status</th>
                    <th className="num-col">Clicks</th>
                    <th>Created (UTC)</th>
                    <th className="num-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link to={`/app/links/${item.id}`} className="short-link-anchor">
                          /{item.shortCode}
                        </Link>
                      </td>
                      <td>
                        <div className="url-dest" title={item.originalUrl}>
                          {item.originalUrl}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="num-col">{item.totalClicks.toLocaleString()}</td>
                      <td className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {item.createdAt.slice(0, 10)}
                      </td>
                      <td className="num-col">
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            justifyContent: "flex-end",
                          }}
                        >
                          <CopyButton text={item.shortUrl} />
                          <a
                            href={item.shortUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="copy-chip"
                            title={`Open ${item.shortUrl}`}
                            aria-label={`Open ${item.shortUrl} in new tab`}
                          >
                            <ExternalLink size={13} aria-hidden="true" />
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
