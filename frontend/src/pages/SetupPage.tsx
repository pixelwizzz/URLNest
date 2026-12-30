/**
 * First-run administrator setup page protected by the one-time `SETUP_TOKEN`.
 */

import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, Moon, Sun } from "lucide-react";
import { RouteTrace } from "../components/RouteTrace.js";
import { useAuthSession, useSetupMutation, useSetupStatus } from "../hooks/use-auth.js";
import { useTheme } from "../hooks/use-theme.js";
import { ApiClientError } from "../services/api-client.js";

/** Initial administrator creation screen. */
export function SetupPage() {
  const [setupToken, setSetupToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const setupStatus = useSetupStatus();
  const session = useAuthSession();
  const setupMutation = useSetupMutation();

  if (session.data) {
    return <Navigate to="/" replace />;
  }

  if (setupStatus.data?.isSetUp) {
    return <Navigate to="/login" replace />;
  }

  /** Submits initial setup token and administrator credentials. */
  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    try {
      await setupMutation.mutateAsync({
        setupToken: setupToken.trim(),
        email: email.trim(),
        password,
      });
      void navigate("/login", { state: { setupComplete: true }, replace: true });
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Setup failed. Verify the server is reachable and try again.");
      }
    }
  }

  return (
    <div className="auth-layout">
      <section className="auth-showcase" aria-label="URLNest architecture overview">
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
            <h1 className="page-title">Self-hosted link routing with asynchronous analytics.</h1>
            <p className="page-subtitle" style={{ fontSize: 15, maxWidth: "46ch", marginTop: 10 }}>
              Redirects resolve via Redis cache-aside with PostgreSQL fallback while click events
              stream asynchronously—never storing visitor IP addresses.
            </p>
          </div>

          <RouteTrace
            shortCode="Q0u"
            destinationUrl="https://docs.example.com/release"
            status="active"
            expiresAt={null}
            mode="live"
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
            Protected by one-time <code className="mono">SETUP_TOKEN</code>.
          </span>
        </div>
      </section>

      <main className="auth-form-pane">
        <div className="auth-card">
          <div>
            <h2 className="page-title" style={{ fontSize: 24 }}>
              Create administrator account
            </h2>
            <p className="page-subtitle">
              Enter the one-time setup token from your server logs or{" "}
              <code className="mono">.env</code>.
            </p>
          </div>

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
              <label className="field-label" htmlFor="setup-token">
                Setup token
              </label>
              <input
                id="setup-token"
                className="input-control mono"
                type="password"
                required
                autoFocus
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
              />
            </div>

            <div className="field-stack">
              <label className="field-label" htmlFor="setup-email">
                Administrator email
              </label>
              <input
                id="setup-email"
                className="input-control"
                type="email"
                required
                autoComplete="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field-stack">
              <label className="field-label" htmlFor="setup-password">
                Password
              </label>
              <input
                id="setup-password"
                className="input-control"
                type="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <span className="field-hint">12 to 128 characters. Hashed with Argon2id.</span>
            </div>

            <button
              type="submit"
              className="ts-button"
              style={{ width: "100%" }}
              disabled={setupMutation.isPending}
            >
              {setupMutation.isPending ? "Creating administrator..." : "Complete setup"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
