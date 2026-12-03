import Link from "next/link";
import { CommandBox } from "./CommandBox";
import { HeroCardGraph } from "./HeroCardGraph";
import { hero, site } from "./content";

function ArrowDown() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
      <path
        d="M8 3v9M4.5 8.5 8 12l3.5-3.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Hero() {
  return (
    <section className="gw-hero">
      <div className="gw-wrap">
        <div className="gw-hero__free">
          <div className="gw-hero__meta">
            <span>Open protocol</span>
            <span>
              {site.version} / {site.status.toLowerCase()}
            </span>
          </div>

          <div className="gw-hero__grid">
            <div className="gw-hero__copy">
              <h1 className="gw-hero__title">
                <span className="gw-hero__line">{hero.titleLead}</span>{" "}
                <span className="gw-hero__line gw-hero__line--display">
                  {hero.titleAccent}
                  <span className="gw-dot">.</span>
                </span>
              </h1>

              <p className="gw-hero__lede">{hero.lede}</p>

              <div className="gw-hero__action">
                <span className="gw-label">{hero.commandLabel}</span>
                <CommandBox
                  id="install"
                  command={hero.command}
                  hint={hero.commandHint}
                  label="Copy the install command"
                />
                <noscript>
                  <p className="gw-noscript">
                    JavaScript is off. Select the command above and copy it
                    manually.
                  </p>
                </noscript>
              </div>
            </div>

            <div className="gw-hero__visual">
              <HeroCardGraph />
            </div>
          </div>

          <div className="gw-hero__foot">
            <p>Zero dependencies. No account. No API key. GPLv3.</p>
            <a className="gw-textlink" href="#how">
              See how it works
              <ArrowDown />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
