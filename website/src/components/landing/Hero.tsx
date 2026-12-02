import { AgentConsole } from "./AgentConsole";
import { CommandBox } from "./CommandBox";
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
        <div className="gw-hero__copy">
          <div className="gw-hero__eyebrow">
            <span className="gw-status">
              <span className="gw-status__dot" aria-hidden="true" />
              {site.status}
            </span>
            <span className="gw-hero__version">{site.version}</span>
            <span className="gw-hero__kicker">{hero.kicker}</span>
          </div>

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
            <span className="gw-hero__links-rule" aria-hidden="true" />
            <a className="gw-textlink" href="#agents">
              Or hand it to your agent
            </a>
          </div>

          <ul className="gw-proof" aria-label="Project facts">
            {hero.proof.map((item) => (
              <li key={item.label}>
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <AgentConsole />
      </div>
    </section>
  );
}
