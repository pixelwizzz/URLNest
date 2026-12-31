/**
 * Ctrl/Cmd+K quick command menu with arrow-key navigation, link search filtering,
 * and lazy query activation only while open.
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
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

/** Normalized command palette row metadata. */
interface PaletteEntry {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly kind: "command" | "link";
  readonly keywords: string;
  readonly run: () => void;
}

/** Modal `<dialog>` command palette bound to Ctrl/Cmd+K. */
export function CommandMenu({ isOpen, onClose, onOpenCreate }: CommandMenuProps) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const trimmedQuery = query.trim();
  const searchResult = useUrlsList(
    {
      search: trimmedQuery || undefined,
      limit: 6,
    },
    { enabled: isOpen },
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
      setActiveIdx(0);
    } else if (!isOpen && dialog.open) {
      dialog.close();
      setQuery("");
      setActiveIdx(0);
    }
  }, [isOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const staticCommands: PaletteEntry[] = [
      {
        id: "cmd-create",
        label: "Create new short link",
        hint: "Action",
        kind: "command",
        keywords: "create new shorten link add",
        run: onOpenCreate,
      },
      {
        id: "cmd-dashboard",
        label: "Go to Dashboard",
        hint: "/",
        kind: "command",
        keywords: "dashboard overview home ledger",
        run: () => void navigate("/"),
      },
      {
        id: "cmd-links",
        label: "Go to Links Ledger",
        hint: "/app/links",
        kind: "command",
        keywords: "links table manage search",
        run: () => void navigate("/app/links"),
      },
      {
        id: "cmd-docs",
        label: "Open Architecture Docs & Diagrams",
        hint: "/docs",
        kind: "command",
        keywords: "docs documentation diagrams gsap architecture",
        run: () => void navigate("/docs"),
      },
      {
        id: "cmd-settings",
        label: "Go to Settings",
        hint: "/app/settings",
        kind: "command",
        keywords: "settings retention password theme",
        run: () => void navigate("/app/settings"),
      },
      {
        id: "cmd-theme",
        label: `Switch to ${theme === "light" ? "Dark" : "Light"} theme`,
        hint: "Theme",
        kind: "command",
        keywords: "theme dark light appearance",
        run: toggleTheme,
      },
    ];

    const linkEntries: PaletteEntry[] = (searchResult.data?.items ?? []).map((item) => ({
      id: `link-${item.id}`,
      label: `/${item.shortCode}`,
      hint: item.originalUrl,
      kind: "link",
      keywords: `${item.shortCode} ${item.originalUrl}`,
      run: () => void navigate(`/app/links/${item.id}`),
    }));

    if (!trimmedQuery) {
      return [...staticCommands, ...linkEntries];
    }

    const q = trimmedQuery.toLowerCase();
    const matchingCommands = staticCommands.filter(
      (cmd) => cmd.label.toLowerCase().includes(q) || cmd.keywords.toLowerCase().includes(q),
    );
    return [...linkEntries, ...matchingCommands];
  }, [navigate, onOpenCreate, searchResult.data?.items, theme, toggleTheme, trimmedQuery]);

  useEffect(() => {
    setActiveIdx((prev) => (entries.length === 0 ? 0 : Math.min(prev, entries.length - 1)));
  }, [entries.length]);

  /** Executes a selected palette command and closes the dialog. */
  function runAndClose(action: () => void): void {
    action();
    onClose();
  }

  /** Supports ArrowUp, ArrowDown, and Enter selection within the palette input. */
  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (entries.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIdx((prev) => (prev + 1) % entries.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIdx((prev) => (prev - 1 + entries.length) % entries.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = entries[activeIdx];
      if (target) runAndClose(target.run);
    }
  }

  /** Resolves the leading icon for a command palette entry. */
  function renderIcon(id: string) {
    if (id === "cmd-create") return <Plus size={15} aria-hidden="true" />;
    if (id === "cmd-dashboard") return <ArrowUpRight size={15} aria-hidden="true" />;
    if (id === "cmd-links") return <Link2 size={15} aria-hidden="true" />;
    if (id === "cmd-docs") return <BookOpen size={15} aria-hidden="true" />;
    if (id === "cmd-settings") return <Settings size={15} aria-hidden="true" />;
    if (id === "cmd-theme") {
      return theme === "light" ? (
        <Moon size={15} aria-hidden="true" />
      ) : (
        <Sun size={15} aria-hidden="true" />
      );
    }
    return <Link2 size={15} aria-hidden="true" />;
  }

  const activeEntry = entries[activeIdx];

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
          aria-label="Search short codes, destination URLs, or commands"
          aria-controls="command-results-list"
          aria-activedescendant={activeEntry ? activeEntry.id : undefined}
          placeholder="Search short codes, URLs, or jump to a view..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIdx(0);
          }}
          onKeyDown={handleInputKeyDown}
          autoFocus
        />
        <span className="kbd-hint">Esc</span>
      </div>

      <div
        id="command-results-list"
        className="command-results"
        role="listbox"
        aria-label="Results"
      >
        {entries.length === 0 ? (
          <div className="command-empty">No matching links or commands for “{trimmedQuery}”.</div>
        ) : (
          entries.map((entry, idx) => (
            <button
              key={entry.id}
              id={entry.id}
              type="button"
              role="option"
              aria-selected={idx === activeIdx}
              className={`command-item ${idx === activeIdx ? "is-selected" : ""}`}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => runAndClose(entry.run)}
            >
              <span className="command-item-main">
                {renderIcon(entry.id)}
                <span className={entry.kind === "link" ? "mono command-link-code" : ""}>
                  {entry.label}
                </span>
              </span>
              <span className={entry.kind === "link" ? "url-dest command-link-dest" : "kbd-hint"}>
                {entry.hint}
              </span>
            </button>
          ))
        )}
      </div>
    </dialog>
  );
}
