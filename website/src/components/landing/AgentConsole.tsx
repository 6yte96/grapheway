import { console as session } from "./content";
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
        </div>
        <span className="gw-console__sample">{session.sample}</span>
      </div>

      <div className="gw-console__body">
        <div className="gw-console__graph">
          <HeroGraph />
        </div>

        <div className="gw-console__term">
          <pre className="gw-term" tabIndex={0} aria-label="Sample init output">
            <code>
              {lines.map((line, index) => {
                const trimmed = line.trimStart();
                const className = line.startsWith("$")
                  ? "gw-term__cmd"
                  : trimmed.startsWith("✓")
                    ? "gw-term__ok"
                    : trimmed.startsWith("Next:")
                      ? "gw-term__next"
                      : trimmed.startsWith("Open http") ||
                          trimmed.startsWith("Point any") ||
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
        </div>
      </div>
    </div>
  );
}
