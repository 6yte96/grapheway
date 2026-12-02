import Link from "next/link";
import { shift } from "./content";

function ArrowUpRight() {
  return (
    <svg viewBox="0 0 16 16" width="11" height="11" fill="none" aria-hidden="true">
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

        <div className="gw-compare">
          <div className="gw-compare__col gw-compare__col--old">
            <span className="gw-compare__label">Without grapheway</span>
            <ul>
              {shift.compare.map((row) => (
                <li key={row.old}>{row.old}</li>
              ))}
            </ul>
          </div>
          <div className="gw-compare__col gw-compare__col--new">
            <span className="gw-compare__label">With grapheway</span>
            <ul>
              {shift.compare.map((row) => (
                <li key={row.next}>{row.next}</li>
              ))}
            </ul>
          </div>
        </div>

        <p className="gw-receipt">
          {shift.receipt.map((item) => (
            <span key={item}>{item}</span>
          ))}
          <Link href={shift.index.href} className="gw-receipt__link">
            {shift.index.label}
            <ArrowUpRight />
          </Link>
        </p>
      </div>
    </section>
  );
}
