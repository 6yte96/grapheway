import { AgentConsole } from "./AgentConsole";
import { CommandBox } from "./CommandBox";
import { HeroArtifacts } from "./Artifacts";
import { hero } from "./content";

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
        <HeroArtifacts />

        <div className="gw-hero__copy">
          <p className="gw-hero__eyebrow">Open protocol / public beta</p>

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

          <div className="gw-hero__links">
            <a className="gw-textlink" href={hero.secondary.href}>
              {hero.secondary.label}
              <ArrowDown />
            </a>
          </div>
        </div>

        <AgentConsole />
      </div>
    </section>
  );
}
