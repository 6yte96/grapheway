import Link from "next/link";
import { CommandBox } from "./CommandBox";
import { close, site } from "./content";

function External() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
      <path
        d="M4.5 11.5 11.5 4.5M5.5 4.5h6v6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Close() {
  return (
    <section className="gw-close" id="start">
      <div className="gw-close__glow" aria-hidden="true" />
      <div className="gw-wrap gw-close__inner">
        <span className="gw-kicker">{close.kicker}</span>
        <h2 className="gw-close__title">
          {close.title.replace(/\.$/, "")}
          <span className="gw-dot">.</span>
        </h2>
        <p className="gw-close__lede">{close.lede}</p>
        <div className="gw-close__cmd">
          <CommandBox
            id="start-install"
            command={close.command}
            label="Copy the install command"
          />
        </div>
        <div className="gw-close__links">
          {close.links.map((link) =>
            link.external ? (
              <a
                key={link.href}
                href={link.href}
                className="gw-textlink"
                target="_blank"
                rel="noopener noreferrer"
              >
                {link.label}
                <External />
              </a>
            ) : (
              <Link key={link.href} href={link.href} className="gw-textlink">
                {link.label}
                <External />
              </Link>
            ),
          )}
        </div>
        <p className="gw-close__meta">
          {site.license}. Built in the open. No telemetry.
        </p>
      </div>
    </section>
  );
}
