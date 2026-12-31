/**
 * Administrator settings view (`/app/settings`) for theme selection,
 * click/visitor data retention windows, and password rotation.
 */

import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LogIn, Moon, Sun } from "lucide-react";
import { useAuthSession, useChangePasswordMutation, useSetupStatus } from "../hooks/use-auth.js";
import { useTheme } from "../hooks/use-theme.js";
import { useSettings, useUpdateSettingsMutation } from "../hooks/use-urlnest-data.js";
import { ApiClientError } from "../services/api-client.js";

/** Renders operational preferences, retention window controls, and password management. */
export function SettingsPage() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const session = useAuthSession();
  const setupStatus = useSetupStatus();
  const isAuthenticated = Boolean(session.data);
  const authPath = setupStatus.data && !setupStatus.data.isSetUp ? "/setup" : "/login";

  const settingsQuery = useSettings();
  const updateSettings = useUpdateSettingsMutation();
  const changePassword = useChangePasswordMutation();

  const [rawRetentionDays, setRawRetentionDays] = useState(90);
  const [visitorRetentionDays, setVisitorRetentionDays] = useState(90);
  const [retentionNotice, setRetentionNotice] = useState<string | null>(null);
  const [retentionError, setRetentionError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setRawRetentionDays(settingsQuery.data.rawRetentionDays);
    setVisitorRetentionDays(settingsQuery.data.visitorRetentionDays);
  }, [settingsQuery.data]);

  /** Saves updated raw click and visitor retention windows. */
  async function handleSaveRetention(event: FormEvent): Promise<void> {
    event.preventDefault();
    setRetentionNotice(null);
    setRetentionError(null);

    try {
      await updateSettings.mutateAsync({
        rawRetentionDays,
        visitorRetentionDays,
      });
      setRetentionNotice("Retention policy updated.");
    } catch (error: unknown) {
      setRetentionError(
        error instanceof ApiClientError ? error.message : "Could not update retention policy.",
      );
    }
  }

  /** Updates the administrator password and invalidates all active sessions. */
  async function handleChangePassword(event: FormEvent): Promise<void> {
    event.preventDefault();
    setPasswordError(null);

    if (newPassword !== confirmNewPassword) {
      setPasswordError("New passwords do not match. Re-enter both fields identically.");
      return;
    }

    try {
      await changePassword.mutateAsync({ currentPassword, newPassword });
      void navigate("/login", { state: { passwordChanged: true }, replace: true });
    } catch (error: unknown) {
      setPasswordError(
        error instanceof ApiClientError ? error.message : "Could not update password.",
      );
    }
  }

  return (
    <div className="stack-grid" style={{ maxWidth: 820 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Theme preferences, privacy retention windows, and administrator credentials.
          </p>
        </div>
      </div>

      <section className="panel" aria-label="Appearance">
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="panel-title">Appearance</h2>
            <p className="panel-meta" style={{ margin: "4px 0 0" }}>
              Switch between crisp neutral Light mode and high-contrast Graphite Dark mode.
            </p>
          </div>

          <div className="segmented" role="group" aria-label="Color theme">
            <button
              type="button"
              aria-pressed={theme === "light"}
              onClick={() => setTheme("light")}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Sun size={14} aria-hidden="true" />
                Light
              </span>
            </button>
            <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Moon size={14} aria-hidden="true" />
                Dark
              </span>
            </button>
          </div>
        </div>
      </section>

      {!isAuthenticated ? (
        <section className="panel" aria-label="Administrator settings locked">
          <div className="panel-head" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="panel-title">Data retention &amp; credentials</h2>
              <p className="panel-meta" style={{ margin: "4px 0 0" }}>
                Sign in as the administrator to unlock PostgreSQL retention and password controls.
              </p>
            </div>
            <Link to={authPath} className="ts-button">
              <LogIn size={15} aria-hidden="true" />
              <span>{authPath === "/setup" ? "Complete setup" : "Admin sign in"}</span>
            </Link>
          </div>

          <ul
            className="panel-meta"
            style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}
          >
            <li>
              Configure raw click event pruning and visitor hash retention windows (1–3650 days).
            </li>
            <li>Rotate the Argon2id administrator password and revoke all active sessions.</li>
          </ul>
        </section>
      ) : (
        <>
          <section className="panel" aria-label="Data retention">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Data retention</h2>
                <p className="panel-meta" style={{ margin: "2px 0 0" }}>
                  Daily aggregates are kept permanently; raw click logs and visitor hashes expire
                  after these windows.
                </p>
              </div>
            </div>

            {settingsQuery.isError && (
              <div className="alert-banner is-error" role="alert" style={{ marginBottom: 14 }}>
                <span>Could not load saved retention settings.</span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void settingsQuery.refetch()}
                >
                  Retry
                </button>
              </div>
            )}

            {retentionNotice && (
              <div className="alert-banner is-success" role="status" style={{ marginBottom: 14 }}>
                <span>{retentionNotice}</span>
              </div>
            )}
            {retentionError && (
              <div className="alert-banner is-error" role="alert" style={{ marginBottom: 14 }}>
                <span>{retentionError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                void handleSaveRetention(e);
              }}
              style={{ display: "grid", gap: 16 }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 16,
                }}
              >
                <div className="field-stack">
                  <label className="field-label" htmlFor="raw-retention">
                    Raw click events (days)
                  </label>
                  <input
                    id="raw-retention"
                    className="input-control tabular"
                    type="number"
                    min={1}
                    max={3650}
                    required
                    value={rawRetentionDays}
                    onChange={(e) => setRawRetentionDays(Number(e.target.value))}
                  />
                </div>

                <div className="field-stack">
                  <label className="field-label" htmlFor="visitor-retention">
                    Unique visitor hashes (days)
                  </label>
                  <input
                    id="visitor-retention"
                    className="input-control tabular"
                    type="number"
                    min={1}
                    max={3650}
                    required
                    value={visitorRetentionDays}
                    onChange={(e) => setVisitorRetentionDays(Number(e.target.value))}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="submit"
                  className="ts-button"
                  disabled={
                    settingsQuery.isLoading || settingsQuery.isError || updateSettings.isPending
                  }
                >
                  {updateSettings.isPending ? "Saving..." : "Save retention policy"}
                </button>
              </div>
            </form>
          </section>

          <section className="panel" aria-label="Change administrator password">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Change password</h2>
                <p className="panel-meta" style={{ margin: "2px 0 0" }}>
                  Updating your password revokes all active administrator sessions immediately.
                </p>
              </div>
            </div>

            {passwordError && (
              <div className="alert-banner is-error" role="alert" style={{ marginBottom: 14 }}>
                <span>{passwordError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                void handleChangePassword(e);
              }}
              style={{ display: "grid", gap: 14 }}
            >
              <div className="field-stack">
                <label className="field-label" htmlFor="current-password">
                  Current password
                </label>
                <div className="input-reveal-wrap">
                  <input
                    id="current-password"
                    className="input-control"
                    type={showCurrentPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="input-reveal-btn"
                    aria-label={
                      showCurrentPassword ? "Hide current password" : "Show current password"
                    }
                    aria-pressed={showCurrentPassword}
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                  >
                    {showCurrentPassword ? (
                      <EyeOff size={15} aria-hidden="true" />
                    ) : (
                      <Eye size={15} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="field-stack">
                <label className="field-label" htmlFor="new-password">
                  New password
                </label>
                <div className="input-reveal-wrap">
                  <input
                    id="new-password"
                    className="input-control"
                    type={showNewPassword ? "text" : "password"}
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="input-reveal-btn"
                    aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                    aria-pressed={showNewPassword}
                    onClick={() => setShowNewPassword((prev) => !prev)}
                  >
                    {showNewPassword ? (
                      <EyeOff size={15} aria-hidden="true" />
                    ) : (
                      <Eye size={15} aria-hidden="true" />
                    )}
                  </button>
                </div>
                <span className="field-hint">12 to 128 characters. Hashed with Argon2id.</span>
              </div>

              <div className="field-stack">
                <label className="field-label" htmlFor="confirm-new-password">
                  Confirm new password
                </label>
                <input
                  id="confirm-new-password"
                  className="input-control"
                  type={showNewPassword ? "text" : "password"}
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="submit" className="btn-secondary" disabled={changePassword.isPending}>
                  {changePassword.isPending ? "Updating..." : "Update password"}
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
