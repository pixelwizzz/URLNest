/**
 * Initial administrator setup flow (`/setup`) rendered before the first
 * admin account exists in PostgreSQL.
 */

import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell } from "../components/AuthShell.js";
import { useAuthSession, useSetupMutation, useSetupStatus } from "../hooks/use-auth.js";
import { ApiClientError } from "../services/api-client.js";

/** Renders the one-time administrator provisioning form. */
export function SetupPage() {
  const [setupToken, setSetupToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const navigate = useNavigate();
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

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match. Re-enter both fields identically.");
      return;
    }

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

  const isCheckingSetup = session.isLoading || setupStatus.isLoading;

  return (
    <AuthShell
      showcaseLabel="URLNest architecture overview"
      headline="Self-hosted link routing with asynchronous analytics."
      description="Redirects resolve via Redis cache-aside with PostgreSQL fallback while click events stream asynchronously—never storing visitor IP addresses."
      traceShortCode="Q0u"
      traceDestinationUrl="https://docs.example.com/release"
      traceMode="live"
      footerHint={
        <>
          Protected by one-time <code className="mono">SETUP_TOKEN</code>.
        </>
      }
    >
      {isCheckingSetup ? (
        <div
          style={{ display: "grid", gap: 14 }}
          aria-busy="true"
          aria-label="Checking setup state"
        >
          <div className="skeleton" style={{ height: 32, width: "75%" }} />
          <div className="skeleton" style={{ height: 18, width: "92%" }} />
          <div className="skeleton" style={{ height: 42, width: "100%" }} />
          <div className="skeleton" style={{ height: 42, width: "100%" }} />
          <div className="skeleton" style={{ height: 42, width: "100%" }} />
          <div className="skeleton" style={{ height: 42, width: "100%" }} />
        </div>
      ) : (
        <>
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
              <div className="input-reveal-wrap">
                <input
                  id="setup-token"
                  className="input-control mono"
                  type={showToken ? "text" : "password"}
                  required
                  autoFocus
                  value={setupToken}
                  onChange={(e) => setSetupToken(e.target.value)}
                />
                <button
                  type="button"
                  className="input-reveal-btn"
                  aria-label={showToken ? "Hide setup token" : "Show setup token"}
                  aria-pressed={showToken}
                  onClick={() => setShowToken((prev) => !prev)}
                >
                  {showToken ? (
                    <EyeOff size={15} aria-hidden="true" />
                  ) : (
                    <Eye size={15} aria-hidden="true" />
                  )}
                </button>
              </div>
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
              <div className="input-reveal-wrap">
                <input
                  id="setup-password"
                  className="input-control"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="input-reveal-btn"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? (
                    <EyeOff size={15} aria-hidden="true" />
                  ) : (
                    <Eye size={15} aria-hidden="true" />
                  )}
                </button>
              </div>
              <span className="field-hint">12 to 128 characters. Hashed with Argon2id.</span>
            </div>

            <div className="field-stack">
              <label className="field-label" htmlFor="setup-password-confirm">
                Confirm password
              </label>
              <input
                id="setup-password-confirm"
                className="input-control"
                type={showPassword ? "text" : "password"}
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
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
        </>
      )}
    </AuthShell>
  );
}
