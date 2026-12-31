/**
 * Administrator login route (`/login`) using AuthShell with loading guard,
 * password visibility toggle, and setup/password-change status banners.
 */

import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell } from "../components/AuthShell.js";
import { useAuthSession, useLoginMutation, useSetupStatus } from "../hooks/use-auth.js";
import { ApiClientError } from "../services/api-client.js";

/** Optional router state passed to the login screen after setup or password update. */
interface LoginLocationState {
  setupComplete?: boolean;
  passwordChanged?: boolean;
  from?: string;
}

/** Renders the administrator login screen. */
export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const location = useLocation();
  const navigate = useNavigate();
  const setupStatus = useSetupStatus();
  const session = useAuthSession();
  const loginMutation = useLoginMutation();

  const locationState = location.state as LoginLocationState | null;
  const setupCompleteBanner = locationState?.setupComplete === true;
  const passwordChangedBanner = locationState?.passwordChanged === true;
  const returnTo =
    locationState?.from && locationState.from.startsWith("/") ? locationState.from : "/";

  if (session.data) {
    return <Navigate to={returnTo} replace />;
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
      void navigate(returnTo, { replace: true });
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

  const isCheckingSession = session.isLoading || setupStatus.isLoading;

  return (
    <AuthShell
      showcaseLabel="URLNest routing preview"
      headline="Control every short link and watch every hop."
      description="Sessions are stored in PostgreSQL with CSRF protection, while public redirects stay fast on Redis cache-aside."
      traceShortCode="launch"
      traceDestinationUrl="https://example.com/changelog"
      traceMode="cache-hit"
      footerHint={
        <>
          Public redirects resolve at <code className="mono">/:code</code>.
        </>
      }
    >
      {isCheckingSession ? (
        <div style={{ display: "grid", gap: 14 }} aria-busy="true" aria-label="Checking session">
          <div className="skeleton" style={{ height: 32, width: "70%" }} />
          <div className="skeleton" style={{ height: 18, width: "90%" }} />
          <div className="skeleton" style={{ height: 42, width: "100%" }} />
          <div className="skeleton" style={{ height: 42, width: "100%" }} />
          <div className="skeleton" style={{ height: 42, width: "100%" }} />
        </div>
      ) : (
        <>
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

          {passwordChangedBanner && (
            <div className="alert-banner is-success" role="status">
              <span>
                Password updated and active sessions revoked. Sign in with your new password.
              </span>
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
              <div className="input-reveal-wrap">
                <input
                  id="login-password"
                  className="input-control"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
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

          <p className="field-hint" style={{ margin: 0 }}>
            Locked out on a self-hosted deployment? Update the administrator password hash in
            PostgreSQL or restart setup on a fresh database with{" "}
            <code className="mono">SETUP_TOKEN</code>.
          </p>
        </>
      )}
    </AuthShell>
  );
}
