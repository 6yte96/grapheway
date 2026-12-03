"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { PROJECT_CONFIG } from "@/config";

function CopyIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
      <path d="M10.5 5.5v-2a1.5 1.5 0 0 0-1.5-1.5H3.5A1.5 1.5 0 0 0 2 3.5v5.5A1.5 1.5 0 0 0 3.5 10.5h2" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
      <path d="m3 8.5 3.2 3.2L13 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
      <path d="M8 1.8 13 3.5v4.1c0 3-2.1 5.2-5 6.6-2.9-1.4-5-3.6-5-6.6V3.5L8 1.8Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="m5.8 7.8 1.5 1.5 3-3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AgentSetup() {
  const { agentSetup } = PROJECT_CONFIG;
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reset = (state: "copied" | "error") => {
    setCopyState(state);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyState("idle"), 2400);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(agentSetup.prompt);
      reset("copied");
    } catch {
      reset("error");
    }
  };

  const label =
    copyState === "copied"
      ? "Copied"
      : copyState === "error"
        ? "Copy failed"
        : "Copy prompt";

  return (
    <div className="gw-setup" id="agent-setup">
      <div className="gw-setup__panel">
        <div className="gw-setup__bar">
          <span className="gw-setup__bar-label">Agent prompt</span>
          <button
            type="button"
            onClick={handleCopy}
            className="gw-copy gw-setup__copy"
            data-state={copyState}
            aria-live="polite"
            title="Copy the agent prompt"
          >
            <span className="gw-copy__icon" aria-hidden="true">
              {copyState === "copied" ? <CheckIcon /> : <CopyIcon />}
            </span>
            <span className="gw-copy__label">{label}</span>
          </button>
        </div>

        <pre
          className="gw-setup__prompt"
          onClick={handleCopy}
          tabIndex={0}
          aria-label="Agent setup prompt. Click to copy."
        >
          {agentSetup.prompt}
        </pre>

        <p className="gw-setup__note">
          <ShieldIcon />
          <span>{agentSetup.note}</span>
        </p>
        <noscript>
          <p className="gw-noscript">
            Copy needs JavaScript. Select the prompt text and copy it manually.
          </p>
        </noscript>
      </div>

      <aside className="gw-setup__side">
        <div>
          <h2>What the agent does</h2>
          <ol className="gw-setup__steps">
            {agentSetup.fullSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>

        <div>
          <h2>{agentSetup.fallbackTitle}</h2>
          <ul className="gw-setup__fallbacks">
            {agentSetup.fallbacks.map((fallback) => (
              <li key={fallback}>{fallback}</li>
            ))}
          </ul>
        </div>

        <div className="gw-setup__actions">
          <Link href="/docs" className="gw-btn gw-btn--accent">
            Read the docs
          </Link>
          <Link href="/" className="gw-textlink">
            Back to home
          </Link>
        </div>
      </aside>
    </div>
  );
}
