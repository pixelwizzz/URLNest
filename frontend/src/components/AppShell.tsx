/**
 * Midnight Transit application shell with a slim Midnight Enamel left navigation rail
 * (slide-over drawer on mobile), single-row 56px top utility bar, honest health
 * readiness pulse strip, Ctrl/Cmd+K command palette, and theme switch.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Activity,
  BookOpen,
  Command,
  ExternalLink,
  Link2,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { useLogoutMutation, useSetupStatus } from "../hooks/use-auth.js";
import { useTheme } from "../hooks/use-theme.js";
import { useHealthReady } from "../hooks/use-urlnest-data.js";
import { BrandMark } from "./BrandMark.js";
import { CommandMenu } from "./CommandMenu.js";
import { CreateLinkDrawer } from "./CreateLinkDrawer.js";

/** Props accepted by AppShell. */
interface AppShellProps {
  readonly userEmail: string | null;
  readonly children: (controls: { openCreateDrawer: () => void }) => ReactNode;
}

/** Maps dependency status to a dot indicator modifier class. */
function statusDotClass(status: string | undefined): string {
  if (status === "ok") return "is-ok";
  if (status === "degraded") return "is-degraded";
  return "is-down";
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** Renders the Midnight Enamel left rail, single-row utility topbar, and global drawers. */
export function AppShell({ userEmail, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const health = useHealthReady();
  const setupStatus = useSetupStatus();
  const logout = useLogoutMutation();
  const location = useLocation();

  const mobilePanelRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const isAuthenticated = Boolean(userEmail);
  const isDashboardRoute = location.pathname === "/" || location.pathname === "/app";
  const isDocsRoute = location.pathname.startsWith("/docs");
  const authPath = setupStatus.data && !setupStatus.data.isSetUp ? "/setup" : "/login";
  const authLabel = setupStatus.data && !setupStatus.data.isSetUp ? "Setup admin" : "Admin sign in";

  useEffect(() => {
    /** Opens or closes the Ctrl/Cmd+K command palette on keyboard shortcut. */
    function onKeyDown(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const firstFocusable = mobilePanelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    firstFocusable?.focus();

    /** Closes mobile drawer on Escape and traps Tab focus inside the panel. */
    function onDrawerKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setMobileOpen(false);
        mobileMenuBtnRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !mobilePanelRef.current) return;
      const focusable = Array.from(
        mobilePanelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", onDrawerKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onDrawerKeyDown);
    };
  }, [mobileOpen]);

  /** Closes the mobile drawer and returns focus to the trigger button. */
  function closeMobileDrawer(): void {
    setMobileOpen(false);
    window.requestAnimationFrame(() => {
      mobileMenuBtnRef.current?.focus();
    });
  }

  const navLinks = (
    <>
      <NavLink
        to="/"
        className={`rail-nav-link ${isDashboardRoute ? "is-active" : ""}`}
        onClick={() => setMobileOpen(false)}
      >
        <Activity size={16} aria-hidden="true" />
        <span>Dashboard</span>
      </NavLink>

      <NavLink
        to="/app/links"
        className="rail-nav-link"
        onClick={() => setMobileOpen(false)}
      >
        <Link2 size={16} aria-hidden="true" />
        <span>Links</span>
      </NavLink>

      <NavLink
        to="/docs"
        className={`rail-nav-link ${isDocsRoute ? "is-active" : ""}`}
        onClick={() => setMobileOpen(false)}
      >
        <BookOpen size={16} aria-hidden="true" />
        <span>Docs &amp; Diagrams</span>
      </NavLink>

      <NavLink
        to="/app/settings"
        className="rail-nav-link"
        onClick={() => setMobileOpen(false)}
      >
        <Settings size={16} aria-hidden="true" />
        <span>Settings</span>
      </NavLink>
    </>
  );

  const liveHealth = health.data?.health;
  const isHealthUnreachable = health.isError;

  return (
    <div className="rail-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <aside className="rail desktop-only" aria-label="Primary workspace navigation">
        <div className="rail-top">
          <Link to="/" className="rail-brand">
            <BrandMark size={26} />
            <span className="brand-name">URLNest</span>
          </Link>

          <nav className="rail-nav" aria-label="Primary navigation">
            {navLinks}
          </nav>
        </div>

        <div className="rail-foot">
          <div className="rail-foot-meta">
            <span>Redis 50ms timeout</span>
            <span>PostgreSQL 17 · Streams</span>
          </div>
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="rail-openapi-link"
          >
            <span>OpenAPI 3.1 JSON</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </aside>

      <div className="shell-main-column">
        <header className="topbar">
          <div className="topbar-left">
            <Link to="/" className="mobile-brand mobile-only">
              <BrandMark size={24} />
              <span className="brand-name">URLNest</span>
            </Link>

            <div className="pulse-strip desktop-only" aria-label="Infrastructure readiness">
              {isHealthUnreachable ? (
                <span className="pulse-item">
                  <span className="pulse-state is-error-text">
                    <span className="pulse-dot is-down" />
                    Probe unreachable
                  </span>
                </span>
              ) : (
                <>
                  <span className="pulse-item">
                    <span>DB</span>
                    <span className="pulse-state">
                      <span
                        className={`pulse-dot ${statusDotClass(liveHealth?.checks.database.status)}`}
                      />
                      {liveHealth?.checks.database.status ?? "—"}
                    </span>
                  </span>

                  <span className="pulse-item">
                    <span>Redis</span>
                    <span className="pulse-state">
                      <span
                        className={`pulse-dot ${statusDotClass(liveHealth?.checks.redis.status)}`}
                      />
                      {liveHealth?.checks.redis.status ?? "—"}
                    </span>
                  </span>

                  <span className="pulse-item">
                    <span>Worker</span>
                    <span className="pulse-state">
                      <span
                        className={`pulse-dot ${statusDotClass(liveHealth?.checks.worker.status)}`}
                      />
                      {liveHealth?.checks.worker.status ?? "—"}
                    </span>
                  </span>
                </>
              )}

              <span className={`mode-pill ${isAuthenticated ? "is-live" : ""}`}>
                {isAuthenticated ? "LIVE ADMIN" : "PREVIEW SANDBOX"}
              </span>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="utility-btn desktop-only"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command menu"
            >
              <Command size={14} aria-hidden="true" />
              <span>Jump</span>
              <span className="kbd-hint">Ctrl+K</span>
            </button>

            <button
              type="button"
              className="utility-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            >
              {theme === "light" ? (
                <Moon size={15} aria-hidden="true" />
              ) : (
                <Sun size={15} aria-hidden="true" />
              )}
              <span className="desktop-only">{theme === "light" ? "Dark" : "Light"}</span>
            </button>

            {isAuthenticated ? (
              <button
                type="button"
                className="utility-btn desktop-only"
                onClick={() => void logout.mutate()}
                aria-label="Sign out"
                title={`Signed in as ${userEmail}`}
              >
                <LogOut size={14} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            ) : (
              <Link to={authPath} className="utility-btn desktop-only">
                <LogIn size={14} aria-hidden="true" />
                <span>{authLabel}</span>
              </Link>
            )}

            <button
              type="button"
              className="btn-secondary topbar-new-link"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={15} aria-hidden="true" />
              <span>New link</span>
            </button>

            <button
              ref={mobileMenuBtnRef}
              type="button"
              className="utility-btn mobile-only icon-touch-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
            >
              <Menu size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="mobile-status-bar mobile-only" aria-label="Infrastructure status">
          <span className={`mode-pill ${isAuthenticated ? "is-live" : ""}`}>
            {isAuthenticated ? "LIVE" : "PREVIEW"}
          </span>
          {isHealthUnreachable ? (
            <span className="pulse-state is-error-text">
              <span className="pulse-dot is-down" />
              Probe unreachable
            </span>
          ) : (
            <span className="pulse-item">
              <span className="pulse-state">
                <span className={`pulse-dot ${statusDotClass(liveHealth?.checks.database.status)}`} />
                DB {liveHealth?.checks.database.status ?? "—"}
              </span>
              <span className="pulse-state">
                <span className={`pulse-dot ${statusDotClass(liveHealth?.checks.redis.status)}`} />
                Redis {liveHealth?.checks.redis.status ?? "—"}
              </span>
              <span className="pulse-state">
                <span className={`pulse-dot ${statusDotClass(liveHealth?.checks.worker.status)}`} />
                Worker {liveHealth?.checks.worker.status ?? "—"}
              </span>
            </span>
          )}
        </div>

        <main id="main-content" className="app-main">
          {children({ openCreateDrawer: () => setCreateOpen(true) })}
        </main>
      </div>

      {mobileOpen && (
        <div
          className="mobile-drawer-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMobileDrawer();
          }}
        >
          <div
            ref={mobilePanelRef}
            className="mobile-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
          >
            <div className="mobile-drawer-head">
              <div className="rail-brand" style={{ padding: 0 }}>
                <BrandMark size={24} />
                <span className="brand-name">URLNest</span>
              </div>
              <button
                type="button"
                className="rail-close-btn"
                onClick={closeMobileDrawer}
                aria-label="Close navigation menu"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <nav className="rail-nav" aria-label="Mobile navigation">
              {navLinks}
            </nav>

            <div className="rail-foot">
              <button
                type="button"
                className="rail-action-btn"
                onClick={() => {
                  setMobileOpen(false);
                  setCommandOpen(true);
                }}
              >
                <Command size={15} aria-hidden="true" />
                <span>Command menu (Ctrl+K)</span>
              </button>

              {isAuthenticated ? (
                <button
                  type="button"
                  className="rail-action-btn"
                  onClick={() => {
                    setMobileOpen(false);
                    void logout.mutate();
                  }}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>Sign out ({userEmail})</span>
                </button>
              ) : (
                <Link
                  to={authPath}
                  className="rail-action-btn"
                  onClick={() => setMobileOpen(false)}
                >
                  <LogIn size={15} aria-hidden="true" />
                  <span>{authLabel}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <CreateLinkDrawer isOpen={createOpen} onClose={() => setCreateOpen(false)} />
      <CommandMenu
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenCreate={() => setCreateOpen(true)}
      />
    </div>
  );
}
