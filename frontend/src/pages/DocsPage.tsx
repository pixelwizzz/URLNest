/**
 * URLNest Documentation Portal (`/docs` and `/docs/:sectionId`) combining
 * "How to Use" and "How It Is Built" guides with 4 interactive GSAP + diagram-design
 * architectural schematics, full-text search, and ADR index.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronDown, List, Search, X } from "lucide-react";
import { CopyButton } from "../components/CopyButton.js";
import { DiagramPlayer } from "../docs-portal/DiagramPlayer.js";
import {
  ADR_LIST,
  DIAGRAM_SPECS,
  DOC_SECTIONS,
  type DocSection,
} from "../docs-portal/docs-data.js";

const COMPOSE_SNIPPET = `# 1. Start PostgreSQL 17 and Redis 8 for development
docker compose -f docker-compose.dev.yml up -d

# 2. Configure environment and install workspaces
cp .env.example .env
pnpm install && pnpm build

# 3. Run API + worker + Vite frontend
pnpm dev`;

const API_SNIPPET = `curl -X POST http://127.0.0.1:3000/api/v1/urls \\
  -H "Content-Type: application/json" \\
  -H "X-CSRF-Token: <csrfToken>" \\
  -b "urlnest_session=<cookie>" \\
  -d '{"originalUrl":"https://example.com/launch","alias":"launch"}'`;

const BACKUP_SNIPPET = `# Dump PostgreSQL database cleanly
docker compose exec -T postgres pg_dump -U urlnest -Fc urlnest > urlnest-$(date +%F).dump

# Restore and clear stale Redis link keys
docker compose stop app
docker compose exec -T postgres pg_restore -U urlnest -d urlnest --clean --if-exists < urlnest.dump
docker compose exec redis sh -c "redis-cli --scan --pattern 'urlnest:url:*' | xargs -r redis-cli del"
docker compose start app`;

/** Renders the prose and schematic body for the selected documentation section. */
function SectionBody({ section }: { readonly section: DocSection }) {
  switch (section.id) {
    case "getting-started":
      return (
        <div className="docs-prose">
          <h2 id="stack-requirements">Requirements &amp; Compose stack</h2>
          <p>
            URLNest ships as a modular TypeScript monolith packaged into a single application image
            alongside PostgreSQL 17 (source of truth) and Redis 8 (cache-aside store and Redis
            Streams buffer). Only port <code className="mono">3000</code> on the application
            container is published to loopback by default.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 6 }}>
            <CopyButton text={COMPOSE_SNIPPET} label="Copy commands" />
          </div>
          <pre className="docs-code-block">
            <code>{COMPOSE_SNIPPET}</code>
          </pre>

          <h2 id="first-run-setup">First-run setup token</h2>
          <p>
            URLNest enforces a single administrator account at the database level via a unique{" "}
            <code className="mono">singleton</code> constraint on{" "}
            <code className="mono">users</code>. On first boot, obtain the one-time{" "}
            <code className="mono">SETUP_TOKEN</code> from your environment or server logs and
            complete setup at{" "}
            <Link to="/setup" className="panel-link mono">
              /setup
            </Link>
            .
          </p>

          <h2 id="health-probes">Liveness &amp; readiness probes</h2>
          <div className="ledger-wrap">
            <table className="docs-spec-table">
              <thead>
                <tr>
                  <th scope="col">Endpoint</th>
                  <th scope="col">Behavior</th>
                  <th scope="col">Status codes</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="mono">GET /health/live</td>
                  <td>Verifies the Fastify HTTP process is responsive.</td>
                  <td className="mono">200</td>
                </tr>
                <tr>
                  <td className="mono">GET /health/ready</td>
                  <td>
                    Checks PostgreSQL, Redis, and worker heartbeat (
                    <code className="mono">urlnest:worker:heartbeat</code>). Redirects stay active
                    when Redis or worker is down, returning <code className="mono">degraded</code>.
                  </td>
                  <td className="mono">200 / 503</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      );

    case "using-urlnest":
      return (
        <div className="docs-prose">
          <h2 id="dashboard-workflow">Dashboard &amp; Route Trace</h2>
          <p>
            Create links directly from the homepage quick-shortener or the full{" "}
            <code className="mono">New link</code> drawer. Leave the alias blank to encode the
            PostgreSQL sequence ID (starting at <code className="mono">100000</code>) into a
            case-sensitive Base62 code, or provide a custom alias (3–32 characters, excluding
            reserved paths like <code className="mono">api</code>, <code className="mono">app</code>
            , and <code className="mono">docs</code>).
          </p>
          <p>
            Open any short link row or press <code className="mono">Ctrl/Cmd+K</code> to inspect its{" "}
            <strong>Route Trace</strong>, edit destination URLs, toggle active/paused status (HTTP
            410 Gone), or set an expiration timestamp.
          </p>

          <h2 id="api-and-csrf">Management API &amp; CSRF</h2>
          <p>
            State-changing requests under <code className="mono">/api/v1</code> validate both the{" "}
            <code className="mono">urlnest_session</code> HttpOnly cookie, the{" "}
            <code className="mono">X-CSRF-Token</code> header, and the request{" "}
            <code className="mono">Origin</code> against{" "}
            <code className="mono">PUBLIC_BASE_URL</code>.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 6 }}>
            <CopyButton text={API_SNIPPET} label="Copy curl" />
          </div>
          <pre className="docs-code-block">
            <code>{API_SNIPPET}</code>
          </pre>

          <h2 id="backup-restore">Backup &amp; restore workflow</h2>
          <p>
            PostgreSQL holds every URL, session, raw click event, and daily rollup. After restoring
            a dump onto a clean host, flush <code className="mono">urlnest:url:*</code> keys in
            Redis so stale targets are never served.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 6 }}>
            <CopyButton text={BACKUP_SNIPPET} label="Copy script" />
          </div>
          <pre className="docs-code-block">
            <code>{BACKUP_SNIPPET}</code>
          </pre>
        </div>
      );

    case "redirect-flow":
      return (
        <div style={{ display: "grid", gap: 24 }}>
          <div id="redirect-diagram">
            <DiagramPlayer spec={DIAGRAM_SPECS.redirect} />
          </div>

          <div className="docs-prose">
            <h2 id="status-semantics">HTTP 302, 404, 410 &amp; 503 rules</h2>
            <p>
              URLNest uses <code className="mono">302 Found</code> with{" "}
              <code className="mono">Cache-Control: private, no-store</code> instead of 301 so
              browser caches never lock out analytics or destination edits. Redis lookups use a 50ms
              timeout with offline queuing disabled so a cache outage immediately falls back to
              PostgreSQL.
            </p>
            <div className="ledger-wrap">
              <table className="docs-spec-table">
                <thead>
                  <tr>
                    <th scope="col">Condition</th>
                    <th scope="col">HTTP Status</th>
                    <th scope="col">Redis Key / Side Effect</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Active link</td>
                    <td className="mono">302 Found</td>
                    <td>
                      Caches payload for 1h (or until <code className="mono">expiresAt</code>);{" "}
                      <code className="mono">GET</code> publishes click event,{" "}
                      <code className="mono">HEAD</code> skips stream.
                    </td>
                  </tr>
                  <tr>
                    <td>Unknown or invalid code</td>
                    <td className="mono">404 Not Found</td>
                    <td>
                      Negative-cached for 60s via <code className="mono">SET NX</code>.
                    </td>
                  </tr>
                  <tr>
                    <td>Paused, expired, or soft-deleted</td>
                    <td className="mono">410 Gone</td>
                    <td>No redirect and no click event recorded.</td>
                  </tr>
                  <tr>
                    <td>PostgreSQL down on cache miss</td>
                    <td className="mono">503 Unavailable</td>
                    <td>Cached links continue redirecting from Redis.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );

    case "analytics-pipeline":
      return (
        <div style={{ display: "grid", gap: 24 }}>
          <div id="pipeline-diagram">
            <DiagramPlayer spec={DIAGRAM_SPECS.pipeline} />
          </div>

          <div className="docs-prose">
            <h2 id="privacy-model">IP-free visitor estimation</h2>
            <p>
              Raw IP addresses never enter Redis or PostgreSQL. When a click arrives, the API
              performs an optional in-memory lookup against a local{" "}
              <code className="mono">.mmdb</code> GeoIP file, discards the IP, hashes the{" "}
              <code className="mono">un_vid</code> first-party cookie with{" "}
              <code className="mono">HMAC-SHA256</code>, and stores only the referrer hostname.
            </p>
            <p>
              Bot traffic is flagged by user-agent parsing inside the worker and excluded from
              dashboard totals. Daily aggregates remain permanently while raw click logs and daily
              visitor hashes prune automatically on the configured retention schedule.
            </p>
          </div>
        </div>
      );

    case "system-architecture":
      return (
        <div style={{ display: "grid", gap: 24 }}>
          <div id="architecture-diagram">
            <DiagramPlayer spec={DIAGRAM_SPECS.architecture} />
          </div>

          <div className="docs-prose">
            <h2 id="module-boundaries">Codebase module boundaries</h2>
            <p>
              URLNest avoids microservice sprawl while preserving strict internal seams: routes
              define Zod schemas and guards, controllers map HTTP to service calls, services contain
              business logic without Fastify imports, and repositories isolate Drizzle SQL queries.
            </p>
            <div className="ledger-wrap">
              <table className="docs-spec-table">
                <thead>
                  <tr>
                    <th scope="col">Workspace</th>
                    <th scope="col">Responsibility</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="mono">shared/</td>
                    <td>
                      Zod contracts, error envelope schemas, and Base62/reserved-code constants
                      shared by API, worker, and React.
                    </td>
                  </tr>
                  <tr>
                    <td className="mono">backend/src/api/</td>
                    <td>
                      Fastify routes, CSRF/origin/session guards, OpenAPI 3.1 generation, and SPA
                      static serving.
                    </td>
                  </tr>
                  <tr>
                    <td className="mono">backend/src/worker/</td>
                    <td>
                      Redis Streams consumer group (<code className="mono">analytics</code>), DLQ
                      routing, retention pruning, and heartbeat.
                    </td>
                  </tr>
                  <tr>
                    <td className="mono">frontend/</td>
                    <td>
                      React 19 + TanStack Query + GSAP + vector schematics compiled into static
                      assets served by Fastify.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );

    case "data-model-security":
    default:
      return (
        <div style={{ display: "grid", gap: 24 }}>
          <div id="invalidation-diagram">
            <DiagramPlayer spec={DIAGRAM_SPECS.invalidation} />
          </div>

          <div className="docs-prose">
            <h2 id="adr-index">Architecture Decision Records (001–011)</h2>
            <p>
              Every core trade-off—from Base62 sequential IDs and Argon2id password hashing to
              PostgreSQL-backed sessions—is documented in{" "}
              <code className="mono">docs/decisions/</code>.
            </p>
            <div className="ledger-wrap">
              <table className="docs-spec-table">
                <thead>
                  <tr>
                    <th scope="col">Record</th>
                    <th scope="col">Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {ADR_LIST.map((adr) => (
                    <tr key={adr.id}>
                      <td className="mono" style={{ whiteSpace: "nowrap", fontWeight: 700 }}>
                        {adr.id}
                      </td>
                      <td>{adr.title}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
  }
}

/** Renders the 3-column URLNest Documentation & Architecture Diagram Portal. */
export function DocsPage() {
  const { sectionId } = useParams<{ sectionId?: string }>();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const articleTopRef = useRef<HTMLDivElement | null>(null);
  const didMountRef = useRef(false);

  const activeIndex = Math.max(
    0,
    DOC_SECTIONS.findIndex((s) => s.id === sectionId),
  );
  const activeSection = DOC_SECTIONS[activeIndex] ?? DOC_SECTIONS[0]!;
  const prevSection = activeIndex > 0 ? DOC_SECTIONS[activeIndex - 1] : undefined;
  const nextSection =
    activeIndex < DOC_SECTIONS.length - 1 ? DOC_SECTIONS[activeIndex + 1] : undefined;

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.filter((sec) => {
      const diagram = sec.diagramId ? DIAGRAM_SPECS[sec.diagramId] : undefined;
      const hay = [
        sec.title,
        sec.summary,
        sec.category,
        ...sec.headings.map((h) => h.label),
        ...(diagram
          ? diagram.scenarios.flatMap((sc) => [
              sc.label,
              sc.summary,
              ...sc.steps.map((st) => `${st.title} ${st.detail}`),
            ])
          : []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [searchQuery]);

  const groupedSections = useMemo(() => {
    const groups: { label: DocSection["category"]; items: DocSection[] }[] = [
      { label: "How to Use", items: [] },
      { label: "How It Is Built", items: [] },
    ];
    for (const sec of filteredSections) {
      const target = groups.find((g) => g.label === sec.category);
      if (target) target.items.push(sec);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [filteredSections]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    articleTopRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
  }, [activeSection.id]);

  /** Navigates to a documentation section and closes the mobile drawer. */
  function selectSection(id: string): void {
    setMobileNavOpen(false);
    void navigate(`/docs/${id}`);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Documentation &amp; Architecture</h1>
          <p className="page-subtitle">
            Deploy and operate URLNest, alongside interactive system diagrams for request and
            analytics flows.
          </p>
        </div>

        <Link to="/" className="btn-secondary">
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Back to dashboard</span>
        </Link>
      </div>

      <div className="docs-layout">
        <aside className="docs-sidebar" aria-label="Documentation sections">
          <button
            type="button"
            className="docs-mobile-picker-btn"
            aria-expanded={mobileNavOpen}
            aria-controls="docs-nav-drawer"
            onClick={() => setMobileNavOpen((prev) => !prev)}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <List size={15} aria-hidden="true" />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {activeSection.order} · {activeSection.title}
              </span>
            </span>
            <ChevronDown
              size={15}
              aria-hidden="true"
              style={{
                flexShrink: 0,
                transform: mobileNavOpen ? "rotate(180deg)" : "none",
                transition: "transform var(--motion-fast)",
              }}
            />
          </button>

          <div
            id="docs-nav-drawer"
            className={
              mobileNavOpen || searchQuery.trim().length > 0
                ? "docs-nav-drawer is-open"
                : "docs-nav-drawer"
            }
          >
            <div className="search-wrap" style={{ maxWidth: "100%", position: "relative" }}>
              <Search size={14} aria-hidden="true" />
              <input
                className="input-control"
                style={{ paddingRight: searchQuery ? 36 : undefined }}
                type="search"
                aria-label="Search documentation and diagrams"
                placeholder="Search docs, Redis, DLQ, Base62..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="docs-search-clear"
                  aria-label="Clear documentation search"
                  onClick={() => setSearchQuery("")}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <nav className="docs-nav-list" aria-label="Section index">
              {filteredSections.length === 0 ? (
                <div style={{ display: "grid", gap: 8, padding: "8px 4px" }}>
                  <p className="panel-meta" style={{ margin: 0 }}>
                    No sections match &ldquo;{searchQuery.trim()}&rdquo;.
                  </p>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ width: "fit-content" }}
                    onClick={() => setSearchQuery("")}
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                groupedSections.map((group) => (
                  <div key={group.label} className="docs-nav-group">
                    <div className="docs-nav-group-label">{group.label}</div>
                    {group.items.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        className="docs-nav-btn"
                        aria-current={sec.id === activeSection.id ? "true" : undefined}
                        onClick={() => selectSection(sec.id)}
                      >
                        <span>
                          <span
                            className="mono"
                            style={{ fontSize: 12, color: "var(--text-muted)", marginRight: 8 }}
                          >
                            {sec.order}
                          </span>
                          {sec.title}
                        </span>
                        {sec.diagramId && (
                          <span className="kbd-hint" style={{ flexShrink: 0 }}>
                            Diagram
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ))
              )}
            </nav>
          </div>
        </aside>

        <article className="docs-article" aria-label={activeSection.title}>
          <div
            id="docs-article-top"
            ref={articleTopRef}
            style={{
              paddingBottom: 16,
              borderBottom: "1px solid var(--border-strong)",
              scrollMarginTop: 76,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span className="mode-pill is-live">{activeSection.category}</span>
              <span className="panel-meta mono" style={{ fontSize: 12 }}>
                Section {activeSection.order} · {activeSection.readTime} read
              </span>
            </div>
            <h2
              style={{
                margin: "10px 0 6px",
                fontSize: "clamp(1.45rem, 2.2vw, 1.9rem)",
                fontWeight: 700,
                letterSpacing: "-0.025em",
              }}
            >
              {activeSection.title}
            </h2>
            <p className="panel-meta" style={{ margin: 0, fontSize: 14.5 }}>
              {activeSection.summary}
            </p>
          </div>

          <details className="docs-inline-toc">
            <summary>On this page ({activeSection.headings.length})</summary>
            <div className="docs-inline-toc-links">
              {activeSection.headings.map((heading) => (
                <a key={heading.id} href={`#${heading.id}`} className="docs-toc-link">
                  {heading.label}
                </a>
              ))}
            </div>
          </details>

          <SectionBody section={activeSection} />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
              paddingTop: 20,
              borderTop: "1px solid var(--border-strong)",
            }}
          >
            {prevSection ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => selectSection(prevSection.id)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>{prevSection.title}</span>
              </button>
            ) : (
              <span />
            )}

            {nextSection && (
              <button
                type="button"
                className="ts-button"
                onClick={() => selectSection(nextSection.id)}
              >
                <span>Next: {nextSection.title}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </article>

        <aside className="docs-toc" aria-label="On this page">
          <strong style={{ fontSize: 12, color: "var(--text)" }}>On this page</strong>
          {activeSection.headings.map((heading) => (
            <a key={heading.id} href={`#${heading.id}`} className="docs-toc-link">
              {heading.label}
            </a>
          ))}

          <div
            style={{
              marginTop: 10,
              paddingTop: 12,
              borderTop: "1px solid var(--border)",
              display: "grid",
              gap: 4,
            }}
          >
            <strong style={{ fontSize: 12, color: "var(--text)", marginBottom: 4 }}>
              Quick jump to diagrams
            </strong>
            <button
              type="button"
              className="docs-toc-link docs-toc-btn"
              onClick={() => selectSection("redirect-flow")}
            >
              03 · Redirect &amp; Cache-Aside
            </button>
            <button
              type="button"
              className="docs-toc-link docs-toc-btn"
              onClick={() => selectSection("analytics-pipeline")}
            >
              04 · Async Streams Pipeline
            </button>
            <button
              type="button"
              className="docs-toc-link docs-toc-btn"
              onClick={() => selectSection("system-architecture")}
            >
              05 · Container &amp; Supervisor
            </button>
            <button
              type="button"
              className="docs-toc-link docs-toc-btn"
              onClick={() => selectSection("data-model-security")}
            >
              06 · Base62 &amp; Cache Races
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
