/**
 * One-click clipboard copy button with inline confirmation state.
 */

import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Props accepted by CopyButton. */
interface CopyButtonProps {
  readonly text: string;
  readonly label?: string;
}

/** Copies `text` to the clipboard and briefly announces confirmation on the button. */
export function CopyButton({ text, label = "Copy" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  /** Copies the target string to the browser clipboard and toggles confirmation state. */
  async function handleCopy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback if clipboard API is unavailable in non-secure contexts.
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      className={`copy-chip ${copied ? "is-copied" : ""}`}
      onClick={() => {
        void handleCopy();
      }}
      aria-label={copied ? `Copied ${text}` : `Copy ${text}`}
    >
      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}
