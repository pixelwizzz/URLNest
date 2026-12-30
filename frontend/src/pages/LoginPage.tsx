/**
 * Administrator sign-in page with rate-limit recovery feedback and links back to `/` and `/docs`.
 */

import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, Moon, Sun } from "lucide-react";
import { RouteTrace } from "../components/RouteTrace.js";
import { useAuthSession, useLoginMutation, useSetupStatus } from "../hooks/use-auth.js";
import { useTheme } from "../hooks/use-theme.js";
import { ApiClientError } from "../services/api-client.js";

/** Renders the focused administrator login view. */
export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const setupStatus = useSetupStatus();
  const session = useAuthSession();
  const loginMutation = useLoginMutation();

  const setupCompleteBanner =
    (location.state as { setupComplete?: boolean } | null)?.setupComplete === true;

  if (session.data) {
    return <Navigate to="/" replace />;
  }

  if (setupStatus.data && !setupStatus.data.isSetUp) {
    return <Navigate to="/setup" replace />;
  }

  /** Submits administrator credentials to POST /api/v1/auth/login. */
  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    try {
      await loginMutation.mutateAsync({
        email: email.trim(),
        password,
      });
      void navigate("/", { replace: true });
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.code === "RATE_LIMITED" && error.retryAfterSeconds) {
          setErrorMessage(
            `Too many login attempts. Wait ${error.retryAfterSeconds} seconds before trying again.`,
          );
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setErrorMessage("Could not reach the server. Check your connection and try again.");
      }
    }
  }

  return (
    <div className="auth-layout">
      <section className="auth-showcase" aria-label="URLNest routing preview">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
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
          </Link>

          <div className="toolbar-group">
            <Link to="/docs" className="utility-btn">
              <BookOpen size={14} aria-hidden="true" />
              <span>Docs</span>
            </Link>
            <button type="button" className="utility-btn" onClick={toggleTheme}>
              {theme === "light" ? (
                <Moon size={14} aria-hidden="true" />
              ) : (
                <Sun size={14} aria-hidden="true" />
              )}
              <span>{theme === "light" ? "Obsidian" : "Paper"}</span>
            </button>
          </div>
        </div>

        <div style={{ display: "grid", gap: 20 }}>
          <div>
            <h1 className="page-title">Control every short link and watch every hop.</h1>
            <p className="page-subtitle" style={{ fontSize: 15, maxWidth: "46ch", marginTop: 10 }}>
              Sessions are stored in PostgreSQL with CSRF protection, while public redirects stay
              fast on Redis cache-aside.
            </p>
          </div>

          <RouteTrace
            shortCode="launch"
            destinationUrl="https://example.com/changelog"
            status="active"
            expiresAt={null}
            mode="cache-hit"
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
          <Link
            to="/"
            className="panel-meta"
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to dashboard preview</span>
          </Link>
          <span className="field-hint">
            Public redirects resolve at <code className="mono">/:code</code>.
          </span>
        </div>
      </section>

      <main className="auth-form-pane">
        <div className="auth-card">
          <div>
            <h2 className="page-title" style={{ fontSize: 24 }}>
              Sign in to URLNest
            </h2>
            <p className="page-subtitle">
              Manage links, inspect route traces, and view live analytics.
            </p>
          </div>

          {setupCompleteBanner && (
            <div className="alert-banner is-success" role="status">
              <span>Administrator account created. Sign in with your new credentials.</span>
            </div>
          )}

          {errorMessage && (
            <div className="alert-banner is-error" role="alert">
              <span>{errorMessage}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              void handleSubmit(e);
            }}
            style={{ display: "grid", gap: 16 }}
          >
            <div className="field-stack">
              <label className="field-label" htmlFor="login-email">
                Email
              </label>
              <input
                id="login-email"
                className="input-control"
                type="email"
                required
                autoFocus
                autoComplete="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field-stack">
              <label className="field-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                className="input-control"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="ts-button"
              style={{ width: "100%" }}
              disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
