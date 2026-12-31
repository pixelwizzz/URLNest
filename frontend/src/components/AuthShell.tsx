/**
 * Shared split-screen shell for administrator login and one-time initial setup.
 * Orders the form pane first on narrow viewports so controls stay immediately reachable.
 */

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BookOpen, Moon, Sun } from "lucide-react";
import { BrandMark } from "./BrandMark.js";
import { RouteTrace } from "./RouteTrace.js";
import { useTheme } from "../hooks/use-theme.js";

/** Props accepted by AuthShell. */
interface AuthShellProps {
  readonly showcaseLabel: string;
  readonly headline: string;
  readonly description: string;
  readonly traceShortCode: string;
  readonly traceDestinationUrl: string;
  readonly traceMode: "live" | "cache-hit";
  readonly footerHint: ReactNode;
  readonly children: ReactNode;
}

/** Renders the shared two-column authentication layout with accessible skip link. */
export function AuthShell({
  showcaseLabel,
  headline,
  description,
  traceShortCode,
  traceDestinationUrl,
  traceMode,
  footerHint,
  children,
}: AuthShellProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="auth-layout">
      <a className="skip-link" href="#auth-main">
        Skip to form
      </a>

      <section className="auth-showcase" aria-label={showcaseLabel}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Link to="/" className="rail-brand" style={{ padding: 0, borderBottom: 0 }}>
            <BrandMark size={24} />
            <span className="brand-name">URLNest</span>
          </Link>

          <div className="toolbar-group">
            <Link to="/docs" className="rail-action-btn" style={{ width: "auto" }}>
              <BookOpen size={14} aria-hidden="true" />
              <span>Docs</span>
            </Link>
            <button
              type="button"
              className="rail-action-btn"
              style={{ width: "auto" }}
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Switch to Dark theme" : "Switch to Light theme"}
            >
              {theme === "light" ? (
                <Moon size={14} aria-hidden="true" />
              ) : (
                <Sun size={14} aria-hidden="true" />
              )}
              <span>{theme === "light" ? "Dark" : "Light"}</span>
            </button>
          </div>
        </div>

        <div style={{ display: "grid", gap: 20 }}>
          <div className="auth-showcase-copy">
            <h1 className="page-title">{headline}</h1>
            <p className="page-subtitle" style={{ fontSize: 15, maxWidth: "46ch", marginTop: 10 }}>
              {description}
            </p>
          </div>

          <RouteTrace
            shortCode={traceShortCode}
            destinationUrl={traceDestinationUrl}
            status="active"
            expiresAt={null}
            mode={traceMode}
          />
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <Link to="/" className="rail-action-btn" style={{ width: "fit-content" }}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to dashboard preview</span>
          </Link>
          <span className="auth-showcase-hint">{footerHint}</span>
        </div>
      </section>

      <main id="auth-main" className="auth-form-pane">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
