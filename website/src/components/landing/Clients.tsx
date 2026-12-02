import { clients } from "./content";

export function Clients() {
  return (
    <section className="gw-clients" aria-label="Works with">
      <div className="gw-wrap gw-clients__inner">
        <span className="gw-clients__kicker">{clients.kicker}</span>
        <ul className="gw-clients__list">
          {clients.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <span className="gw-clients__note">{clients.note}</span>
      </div>
    </section>
  );
}
