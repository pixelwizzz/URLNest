/**
 * One-click clipboard copy button with HTTP-origin fallback and aria-live feedback.
 */

import { AlertCircle, Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Props accepted by CopyButton. */
interface CopyButtonProps {
  readonly text: string;
  readonly label?: string;
}

/** Fallback copy path for plain HTTP LAN deployments where `navigator.clipboard` is restricted. */
function legacyCopyText(value: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

/** Copies `text` to the clipboard and briefly announces confirmation on the button. */
export function CopyButton({ text, label = "Copy" }: CopyButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  /** Copies the target string to the browser clipboard and updates status feedback. */
  async function handleCopy(): Promise<void> {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      } else {
        ok = legacyCopyText(text);
      }
    } catch {
      ok = legacyCopyText(text);
    }

    setStatus(ok ? "copied" : "error");
    timerRef.current = window.setTimeout(() => {
      setStatus("idle");
      timerRef.current = null;
    }, 2000);
  }

  const stateClass =
    status === "copied" ? "is-copied" : status === "error" ? "is-copy-error" : "";
  const visibleText = status === "copied" ? "Copied" : status === "error" ? "Copy failed" : label;

  return (
    <>
      <button
        type="button"
        className={`copy-chip ${stateClass}`}
        onClick={() => {
          void handleCopy();
        }}
        aria-label={
          status === "copied"
            ? `Copied ${text}`
            : status === "error"
              ? `Could not copy ${text}`
              : `Copy ${text}`
        }
      >
        {status === "copied" ? (
          <Check size={13} aria-hidden="true" />
        ) : status === "error" ? (
          <AlertCircle size={13} aria-hidden="true" />
        ) : (
          <Copy size={13} aria-hidden="true" />
        )}
        <span>{visibleText}</span>
      </button>
      <span className="sr-only" aria-live="polite">
        {status === "copied"
          ? `Copied ${text} to clipboard`
          : status === "error"
            ? "Clipboard access unavailable on this origin"
            : ""}
      </span>
    </>
  );
}
