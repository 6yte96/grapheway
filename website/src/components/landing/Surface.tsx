import { surface } from "./content";

function ArrowUpRight() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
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

export function Surface() {
  return (
    <section className="gw-section gw-surface" id="surface">
      <div className="gw-wrap">
        <div className="gw-section__head">
          <div className="gw-section__meta">
            <span className="gw-index">03</span>
            <span className="gw-kicker">{surface.kicker}</span>
          </div>
          <div className="gw-section__title">
            <h2 className="gw-h2">
              {surface.titleLead} <em>{surface.titleAccent}</em>
            </h2>
            <p className="gw-lede">{surface.lede}</p>
          </div>
        </div>

        <div className="gw-caps">
          {surface.modules.map((module) => (
            <a
              key={module.n}
              className="gw-cap"
              href={module.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              <div className="gw-cap__top">
                <span className="gw-cap__num">{module.n}</span>
                <h3 className="gw-cap__name">{module.name}</h3>
                <span className="gw-cap__arrow" aria-hidden="true">
                  <ArrowUpRight />
                </span>
              </div>
              <p className="gw-cap__desc">{module.description}</p>
              <div className="gw-cap__foot">
                <code>{module.path}</code>
                <span className="gw-cap__tag">{module.tag}</span>
              </div>
              <span className="gw-sr-only">Opens the source on GitHub in a new tab.</span>
            </a>
          ))}
        </div>

        <div className="gw-stats">
          <div className="gw-stats__grid">
            {surface.stats.map((stat) => (
              <div className="gw-stat" key={stat.label}>
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </div>
            ))}
          </div>
          <div className="gw-stats__proof">
            <span className="gw-stats__verified">{surface.verified}</span>
            <p>{surface.probe}</p>
            <a
              className="gw-textlink"
              href={surface.reference}
              target="_blank"
              rel="noopener noreferrer"
            >
              Technical reference
              <ArrowUpRight />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
