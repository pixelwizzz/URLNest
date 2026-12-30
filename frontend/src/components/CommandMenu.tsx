/**
 * Ctrl/Cmd+K quick command menu for navigation, theme switching, link creation,
 * documentation jump, and jumping straight to matching short links.
 */

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, BookOpen, Link2, Moon, Plus, Search, Settings, Sun } from "lucide-react";
import { useTheme } from "../hooks/use-theme.js";
import { useUrlsList } from "../hooks/use-urlnest-data.js";

/** Props accepted by CommandMenu. */
interface CommandMenuProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onOpenCreate: () => void;
}

/** Modal `<dialog>` command palette bound to Ctrl/Cmd+K. */
export function CommandMenu({ isOpen, onClose, onOpenCreate }: CommandMenuProps) {
  const [query, setQuery] = useState("");
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const searchResult = useUrlsList({
    search: query.trim() || undefined,
    limit: 6,
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
      setQuery("");
    }
  }, [isOpen]);

  /** Executes a selected palette command and closes the dialog. */
  function runAndClose(action: () => void): void {
    action();
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      className="command-dialog"
      aria-label="Command menu"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="command-input-row">
        <Search size={16} aria-hidden="true" />
        <input
          className="command-input"
          type="text"
          placeholder="Search short codes, URLs, or jump to a view..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <span className="kbd-hint">Esc</span>
      </div>

      <div className="command-results">
        <button type="button" className="command-item" onClick={() => runAndClose(onOpenCreate)}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Plus size={15} aria-hidden="true" />
            <span>Create new short link</span>
          </span>
          <span className="kbd-hint">Action</span>
        </button>

        <button
          type="button"
          className="command-item"
          onClick={() => runAndClose(() => void navigate("/"))}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <ArrowUpRight size={15} aria-hidden="true" />
            <span>Go to Dashboard</span>
          </span>
          <span className="kbd-hint">/</span>
        </button>

        <button
          type="button"
          className="command-item"
          onClick={() => runAndClose(() => void navigate("/app/links"))}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Link2 size={15} aria-hidden="true" />
            <span>Go to Links Ledger</span>
          </span>
          <span className="kbd-hint">/app/links</span>
        </button>

        <button
          type="button"
          className="command-item"
          onClick={() => runAndClose(() => void navigate("/docs"))}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <BookOpen size={15} aria-hidden="true" />
            <span>Open Architecture Docs &amp; GSAP Diagrams</span>
          </span>
          <span className="kbd-hint">/docs</span>
        </button>

        <button
          type="button"
          className="command-item"
          onClick={() => runAndClose(() => void navigate("/app/settings"))}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Settings size={15} aria-hidden="true" />
            <span>Go to Settings</span>
          </span>
          <span className="kbd-hint">/app/settings</span>
        </button>

        <button type="button" className="command-item" onClick={() => runAndClose(toggleTheme)}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            {theme === "light" ? (
              <Moon size={15} aria-hidden="true" />
            ) : (
              <Sun size={15} aria-hidden="true" />
            )}
            <span>Switch to {theme === "light" ? "Obsidian dark" : "Paper light"} theme</span>
          </span>
          <span className="kbd-hint">Theme</span>
        </button>

        {(searchResult.data?.items ?? []).length > 0 && (
          <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid var(--border)" }}>
            {(searchResult.data?.items ?? []).map((item) => (
              <button
                key={item.id}
                type="button"
                className="command-item"
                onClick={() => runAndClose(() => void navigate(`/app/links/${item.id}`))}
              >
                <span className="mono" style={{ fontWeight: 600 }}>
                  /{item.shortCode}
                </span>
                <span className="url-dest" style={{ maxWidth: 260 }}>
                  {item.originalUrl}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}
