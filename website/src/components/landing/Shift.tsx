import Link from "next/link";
import { shift } from "./content";

function ArrowUpRight() {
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

function Minus() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
      <path d="M4 8h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
      <path
        d="M3 8h10M9 4l4 4-4 4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Shift() {
  return (
    <section className="gw-section gw-shift" id="why">
      <div className="gw-wrap">
        <div className="gw-statement">
          <span className="gw-kicker">{shift.kicker}</span>
          <h2 className="gw-statement__title">
            {shift.titleLead} <em>{shift.titleAccent}</em>
          </h2>
          <p className="gw-statement__lede">{shift.lede}</p>
        </div>

        <div className="gw-shift__grid">
          <aside className="gw-readiness">
            <span className="gw-kicker">{shift.index.label}</span>
            <div className="gw-readiness__figure">
              <strong>{shift.index.value}</strong>
              <span>{shift.index.suffix}</span>
            </div>
            <p className="gw-readiness__text">{shift.index.text}</p>
            <Link href={shift.index.href} className="gw-textlink">
              {shift.index.cta}
              <ArrowUpRight />
            </Link>
          </aside>

          <div className="gw-compare">
            <div className="gw-compare__col gw-compare__col--old">
              <span className="gw-compare__label">Without grapheway</span>
              <ul>
                {shift.compare.map((row) => (
                  <li key={row.old}>
                    <span className="gw-compare__icon" aria-hidden="true">
                      <Minus />
                    </span>
                    <span>{row.old}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="gw-compare__col gw-compare__col--new">
              <span className="gw-compare__label">With grapheway</span>
              <ul>
                {shift.compare.map((row) => (
                  <li key={row.next}>
                    <span className="gw-compare__icon" aria-hidden="true">
                      <Arrow />
                    </span>
                    <span>{row.next}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
