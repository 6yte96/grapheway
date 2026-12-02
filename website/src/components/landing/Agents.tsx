"use client";

import { useState } from "react";
import Link from "next/link";
import { CopyButton } from "./CopyButton";
import { agents } from "./content";

export function Agents() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="gw-section gw-agents" id="agents">
      <div className="gw-wrap">
        <div className="gw-section__head">
          <div className="gw-section__meta">
            <span className="gw-index">04</span>
            <span className="gw-kicker">{agents.kicker}</span>
          </div>
          <div className="gw-section__title">
            <h2 className="gw-h2">
              {agents.titleLead} <em>{agents.titleAccent}</em>
            </h2>
            <p className="gw-lede">{agents.lede}</p>
          </div>
        </div>

        <div className="gw-agents__grid">
          <div className="gw-agents__copy">
            <ol className="gw-steps">
              {agents.steps.map((step, index) => (
                <li key={step}>
                  <span className="gw-steps__num">0{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <Link className="gw-textlink" href="/setup">
              {agents.cta}
              <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
                <path
                  d="M3 8h10M9 4l4 4-4 4"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
          </div>

          <div className="gw-prompt" data-expanded={expanded}>
            <div className="gw-prompt__bar">
              <span className="gw-pane-head__label">Agent prompt</span>
              <CopyButton
                value={agents.prompt}
                label="Copy prompt"
                copiedLabel="Copied"
                ariaLabel="Copy prompt"
              />
            </div>
            <div className="gw-prompt__body">
              <pre id="gw-prompt-text" tabIndex={0} aria-label="Agent setup prompt">
                <code>{agents.prompt}</code>
              </pre>
            </div>
            <div className="gw-prompt__foot">
              <button
                type="button"
                className="gw-prompt__toggle"
                aria-expanded={expanded}
                aria-controls="gw-prompt-text"
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? "Show less" : "Show full prompt"}
                <svg
                  viewBox="0 0 16 16"
                  width="12"
                  height="12"
                  fill="none"
                  aria-hidden="true"
                  className={expanded ? "is-flipped" : ""}
                >
                  <path
                    d="m4 6 4 4 4-4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <p>{agents.note}</p>
            </div>
          </div>
        </div>

        <div className="gw-hosted gw-hosted--agents">
          <div className="gw-hosted__copy">
            <span className="gw-kicker">{agents.hosted.label}</span>
            <p>{agents.hosted.text}</p>
          </div>
          <div className="gw-hosted__bar">
            <code>{agents.hosted.url}</code>
            <CopyButton
              value={agents.hosted.url}
              label="Copy URL"
              copiedLabel="Copied"
              ariaLabel="Copy URL"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
