/**
 * Editorial Masthead Shell replacing generic SaaS left sidebars.
 * Provides top tab navigation (`Dashboard`, `Links`, `Docs & Diagrams`, `Settings`),
 * live infrastructure pulse strip, Ctrl/Cmd+K command palette, theme switch, and auth state.
 */

import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Activity,
  BookOpen,
  Command,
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

/** Renders the horizontal editorial masthead, live dependency pulse strip, and global drawers. */
export function AppShell({ userEmail, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const health = useHealthReady();
  const setupStatus = useSetupStatus();
  const logout = useLogoutMutation();
  const location = useLocation();

  const isAuthenticated = Boolean(userEmail);
  const isDashboardRoute = location.pathname === "/" || location.pathname === "/app";
  const isDocsRoute = location.pathname.startsWith("/docs");
  const authPath = setupStatus.data && !setupStatus.data.isSetUp ? "/setup" : "/login";
  const authLabel = setupStatus.data && !setupStatus.data.isSetUp ? "Setup admin" : "Sign in";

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

  const navLinks = (
    <>
      <NavLink
        to="/"
        className={`masthead-tab ${isDashboardRoute ? "is-active" : ""}`}
        onClick={() => setMobileOpen(false)}
      >
        <Activity size={15} aria-hidden="true" />
        <span>Dashboard</span>
      </NavLink>

      <NavLink to="/app/links" className="masthead-tab" onClick={() => setMobileOpen(false)}>
        <Link2 size={15} aria-hidden="true" />
        <span>Links</span>
      </NavLink>

      <NavLink
        to="/docs"
        className={`masthead-tab ${isDocsRoute ? "is-active" : ""}`}
        onClick={() => setMobileOpen(false)}
      >
        <BookOpen size={15} aria-hidden="true" />
        <span>Docs &amp; Diagrams</span>
      </NavLink>

      <NavLink to="/app/settings" className="masthead-tab" onClick={() => setMobileOpen(false)}>
        <Settings size={15} aria-hidden="true" />
        <span>Settings</span>
      </NavLink>
    </>
  );

  return (
    <div className="masthead-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="masthead">
        <div className="masthead-inner">
          <div className="masthead-top">
            <div style={{ display: "flex", alignItems: "center", gap: 20, minWidth: 0 }}>
              <Link to="/" className="brand-lockup">
                <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true">
                  <rect width="32" height="32" rx="2" fill="var(--text)" />
                  <path
                    d="M6 22L14 10h4l8 12"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.8"
                    strokeLinecap="square"
                  />
                  <circle cx="16" cy="10" r="2.6" fill="var(--bg)" />
                </svg>
                <span className="brand-name">URLNest</span>
                <span className="brand-edition desktop-only">v1.0</span>
              </Link>

              <nav className="masthead-nav desktop-only" aria-label="Primary navigation">
                {navLinks}
              </nav>
            </div>

            <div className="masthead-actions">
              <button
                type="button"
                className="utility-btn desktop-only"
                onClick={() => setCommandOpen(true)}
                aria-label="Open command menu"
              >
                <Command size={13} aria-hidden="true" />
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
                  <Moon size={14} aria-hidden="true" />
                ) : (
                  <Sun size={14} aria-hidden="true" />
                )}
                <span className="desktop-only">{theme === "light" ? "Obsidian" : "Paper"}</span>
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
                className="ts-button"
                style={{ minHeight: 36, padding: "6px 12px" }}
                onClick={() => setCreateOpen(true)}
              >
                <Plus size={15} aria-hidden="true" />
                <span>New link</span>
              </button>

              <button
                type="button"
                className="utility-btn mobile-only"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="masthead-subbar">
            <div className="pulse-strip" aria-label="Infrastructure readiness">
              <span className={`mode-pill ${isAuthenticated ? "is-live" : ""}`}>
                {isAuthenticated ? "LIVE ADMIN" : "PREVIEW SANDBOX"}
              </span>

              <span className="pulse-item">
                <span>DB</span>
                <span className="pulse-state">
                  <span
                    className={`pulse-dot ${statusDotClass(health.data?.checks.database.status)}`}
                  />
                  {health.data?.checks.database.status ?? "—"}
                </span>
              </span>

              <span className="pulse-item">
                <span>Redis</span>
                <span className="pulse-state">
                  <span
                    className={`pulse-dot ${statusDotClass(health.data?.checks.redis.status)}`}
                  />
                  {health.data?.checks.redis.status ?? "—"}
                </span>
              </span>

              <span className="pulse-item">
                <span>Worker</span>
                <span className="pulse-state">
                  <span
                    className={`pulse-dot ${statusDotClass(health.data?.checks.worker.status)}`}
                  />
                  {health.data?.checks.worker.status ?? "—"}
                </span>
              </span>
            </div>

            <div
              className="desktop-only"
              style={{ display: "flex", gap: 14, alignItems: "center" }}
            >
              <a
                href="/api/v1/openapi.json"
                target="_blank"
                rel="noreferrer"
                className="panel-meta mono"
                style={{ fontSize: 11.5 }}
              >
                OpenAPI 3.1 JSON
              </a>
              {userEmail && (
                <span className="panel-meta mono" style={{ fontSize: 11.5 }}>
                  {userEmail}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div
          className="mobile-drawer-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="mobile-drawer-panel" role="dialog" aria-modal="true" aria-label="Menu">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="brand-name">Navigation</span>
              <button
                type="button"
                className="utility-btn"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <nav style={{ display: "grid", gap: 4 }} aria-label="Mobile navigation">
              {navLinks}
            </nav>

            <div
              style={{
                marginTop: "auto",
                paddingTop: 16,
                borderTop: "1px solid var(--border)",
                display: "grid",
                gap: 10,
              }}
            >
              <button
                type="button"
                className="utility-btn"
                onClick={() => {
                  setMobileOpen(false);
                  setCommandOpen(true);
                }}
              >
                <Command size={14} aria-hidden="true" />
                <span>Command menu (Ctrl+K)</span>
              </button>

              {isAuthenticated ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setMobileOpen(false);
                    void logout.mutate();
                  }}
                >
                  <LogOut size={14} aria-hidden="true" />
                  <span>Sign out ({userEmail})</span>
                </button>
              ) : (
                <Link to={authPath} className="btn-secondary" onClick={() => setMobileOpen(false)}>
                  <LogIn size={14} aria-hidden="true" />
                  <span>{authLabel}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <main id="main-content" className="app-main">
        {children({ openCreateDrawer: () => setCreateOpen(true) })}
      </main>

      <CreateLinkDrawer isOpen={createOpen} onClose={() => setCreateOpen(false)} />
      <CommandMenu
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenCreate={() => setCreateOpen(true)}
      />
    </div>
  );
}
