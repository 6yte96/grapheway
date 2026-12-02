import { console as session, graph } from "./content";
import { HeroGraph } from "./HeroGraph";
import { Mark } from "./Mark";

export function AgentConsole() {
  const lines = session.init.split("\n");

  return (
    <div className="gw-console">
      <div className="gw-console__bar">
        <div className="gw-console__site">
          <Mark size={18} />
          <span className="gw-console__url">{session.url}</span>
          <span className="gw-console__chip">{session.label}</span>
        </div>
        <span className="gw-console__sample">{session.sample}</span>
      </div>

      <div className="gw-console__body">
        <div className="gw-console__graph">
          <div className="gw-pane-head">
            <span className="gw-pane-head__label">{session.graphHead}</span>
            <span className="gw-pane-head__meta">{session.graphMeta}</span>
          </div>

          <HeroGraph />

          <div className="gw-endpoints" aria-label="Agent endpoints">
            {graph.endpoints.map((endpoint) => (
              <span className="gw-endpoint" key={endpoint}>
                <span className="gw-endpoint__dot" aria-hidden="true" />
                <code>{endpoint}</code>
              </span>
            ))}
          </div>
        </div>

        <div className="gw-console__term">
          <div className="gw-pane-head">
            <span className="gw-pane-head__label">{session.initHead}</span>
            <span className="gw-pane-head__meta">{session.initMeta}</span>
          </div>
          <pre className="gw-term" tabIndex={0} aria-label="Sample init output">
            <code>
              {lines.map((line, index) => {
                const trimmed = line.trimStart();
                const className = line.startsWith("$")
                  ? "gw-term__cmd"
                  : trimmed.startsWith("✓")
                    ? "gw-term__ok"
                    : line.includes("grapheway init")
                      ? "gw-term__head"
                      : trimmed.startsWith("Next:")
                        ? "gw-term__next"
                        : trimmed.startsWith("Open http") ||
                            trimmed.startsWith("Point any") ||
                            trimmed.startsWith("to see the live graph") ||
                            trimmed.startsWith("http://localhost")
                          ? "gw-term__link"
                          : undefined;
                return (
                  <span key={`${line}-${index}`} className={className}>
                    {line}
                    {index < lines.length - 1 ? "\n" : ""}
                  </span>
                );
              })}
            </code>
          </pre>
          <p className="gw-term-foot">{session.initAfter}</p>
        </div>
      </div>
    </div>
  );
}
