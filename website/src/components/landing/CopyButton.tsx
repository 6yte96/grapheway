"use client";

import { useEffect, useRef, useState } from "react";

type CopyState = "idle" | "copied" | "error";

type CopyButtonProps = {
  value: string;
  label?: string;
  copiedLabel?: string;
  errorLabel?: string;
  ariaLabel?: string;
  className?: string;
  variant?: "accent" | "ghost" | "bare";
};

function legacyCopy(value: string): boolean {
  if (typeof document === "undefined") return false;
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.top = "0";
  field.style.left = "0";
  field.style.opacity = "0";
  field.style.pointerEvents = "none";
  document.body.appendChild(field);
  field.select();
  field.setSelectionRange(0, value.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(field);
  return ok;
}

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  errorLabel = "Copy failed",
  ariaLabel,
  className = "",
  variant = "ghost",
}: CopyButtonProps) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const settle = (next: CopyState) => {
    setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2600);
  };

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        settle("copied");
        return;
      }
      settle(legacyCopy(value) ? "copied" : "error");
    } catch {
      settle(legacyCopy(value) ? "copied" : "error");
    }
  };

  const visible =
    state === "copied" ? copiedLabel : state === "error" ? errorLabel : label;

  return (
    <button
      type="button"
      onClick={copy}
      className={`gw-copy gw-copy--${variant} ${className}`.trim()}
      data-state={state}
      aria-label={ariaLabel ?? label}
    >
      <span className="gw-copy__icon" aria-hidden="true">
        {state === "copied" ? (
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
            <path
              d="m3 8.5 3.2 3.2L13 4.9"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : state === "error" ? (
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
            <circle cx="8" cy="8" r="6.2" stroke="currentColor" strokeWidth="1.4" />
            <path d="M8 4.8v3.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="8" cy="11.2" r=".9" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
            <rect x="5.4" y="5.4" width="7.4" height="7.4" rx="1.4" stroke="currentColor" strokeWidth="1.3" />
            <path
              d="M10.6 5.4V4.2A1.2 1.2 0 0 0 9.4 3H4.2A1.2 1.2 0 0 0 3 4.2v5.2a1.2 1.2 0 0 0 1.2 1.2h1.2"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
      <span className="gw-copy__label">{visible}</span>
      <span className="gw-sr-only" role="status" aria-live="polite">
        {state === "copied"
          ? "Copied to clipboard."
          : state === "error"
            ? "Could not copy. Select the text and copy it manually."
            : ""}
      </span>
    </button>
  );
}
