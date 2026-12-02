import Link from "next/link";
import { AskArt, GraphArt, CiteArt, ArtLink } from "./Artifacts";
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

const arts = { ask: AskArt, graph: GraphArt, cite: CiteArt };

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

        <div className="gw-shift__trio">
          {shift.trio.map((cell) => {
            const Art = arts[cell.art as keyof typeof arts] ?? GraphArt;
            return (
              <div className="gw-shift__cell" key={cell.title}>
                <Art />
                <h3 className="gw-shift__celltitle">{cell.title}</h3>
                <p className="gw-shift__celltext">{cell.text}</p>
              </div>
            );
          })}
        </div>

        <div className="gw-shift__cta">
          <Link href={shift.cta.href} className="gw-textlink">
            {shift.cta.label}
            <ArrowUpRight />
          </Link>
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
