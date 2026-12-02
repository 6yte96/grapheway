"use client";

import { useRef, useState } from "react";
import { CopyButton } from "./CopyButton";
import { demo } from "./content";

export function Demo() {
  const [activeId, setActiveId] = useState(demo.tabs[0]?.id ?? "");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = demo.tabs.find((tab) => tab.id === activeId) ?? demo.tabs[0];

  if (!active) return null;

  const onKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentId: string,
  ) => {
    const index = demo.tabs.findIndex((tab) => tab.id === currentId);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % demo.tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + demo.tabs.length) % demo.tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = demo.tabs.length - 1;
    else return;
    event.preventDefault();
    const nextTab = demo.tabs[next];
    if (!nextTab) return;
    setActiveId(nextTab.id);
    tabRefs.current[next]?.focus();
  };

  return (
    <section className="gw-section gw-demo-section" id="run">
      <div className="gw-wrap">
        <div className="gw-section__head">
          <div className="gw-section__meta">
            <span className="gw-index">02</span>
            <span className="gw-kicker">{demo.kicker}</span>
          </div>
          <div className="gw-section__title">
            <h2 className="gw-h2">
              {demo.titleLead} <em>{demo.titleAccent}</em>
            </h2>
            <p className="gw-lede">{demo.lede}</p>
          </div>
        </div>

        <div className="gw-terminal">
          <div className="gw-terminal__bar">
            <div className="gw-tabs" role="tablist" aria-label="Command examples">
              {demo.tabs.map((tab, index) => (
                <button
                  key={tab.id}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`gw-tab-${tab.id}`}
                  aria-selected={tab.id === active.id}
                  aria-controls="gw-demo-panel"
                  tabIndex={tab.id === active.id ? 0 : -1}
                  className={`gw-tab ${tab.id === active.id ? "is-active" : ""}`}
                  onClick={() => setActiveId(tab.id)}
                  onKeyDown={(event) => onKeyDown(event, tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="gw-terminal__tools">
              <span className="gw-terminal__file">{active.file}</span>
              <CopyButton
                key={active.id}
                value={active.copyValue ?? active.code}
                label={active.copyLabel ?? "Copy code"}
                copiedLabel="Copied"
                ariaLabel={`${active.copyLabel ?? "Copy code"} from the ${active.label} example`}
              />
            </div>
          </div>

          <div
            className="gw-terminal__body"
            id="gw-demo-panel"
            role="tabpanel"
            aria-labelledby={`gw-tab-${active.id}`}
            tabIndex={0}
          >
            <pre className="gw-code" tabIndex={0} aria-label={`${active.label} example`}>
              <code>{active.code}</code>
            </pre>
          </div>
        </div>

        <div className="gw-demo__meta">
          <p className="gw-terminal__note">{demo.note}</p>
          <div className="gw-hosted">
            <div className="gw-hosted__copy">
              <span className="gw-kicker">{demo.hosted.label}</span>
              <p>{demo.hosted.text}</p>
            </div>
            <div className="gw-hosted__bar">
              <code>{demo.hosted.url}</code>
              <CopyButton
                value={demo.hosted.url}
                label="Copy URL"
                copiedLabel="Copied"
                ariaLabel="Copy URL"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
