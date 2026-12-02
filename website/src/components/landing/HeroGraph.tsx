import { graph } from "./content";
import { Mark } from "./Mark";

type IconName =
  | "page"
  | "tag"
  | "list"
  | "compass"
  | "graph"
  | "terminal"
  | "bolt";

function NodeIcon({ name }: { name: IconName }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.35,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };

  switch (name) {
    case "page":
      return (
        <svg {...common}>
          <path d="M4 2.2h5.1l3 3v8.6H4z" />
          <path d="M9.1 2.2v3h3M6 8h4M6 10.5h4" />
        </svg>
      );
    case "tag":
      return (
        <svg {...common}>
          <path d="M8.6 2.2h5.2v5.2l-6.2 6.2-5.2-5.2 6.2-6.2Z" />
          <circle cx="11.2" cy="4.8" r=".9" />
        </svg>
      );
    case "list":
      return (
        <svg {...common}>
          <path d="M5.6 4h7.8M5.6 8h7.8M5.6 12h7.8" />
          <circle cx="2.8" cy="4" r=".8" />
          <circle cx="2.8" cy="8" r=".8" />
          <circle cx="2.8" cy="12" r=".8" />
        </svg>
      );
    case "compass":
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5.7" />
          <path d="m10.4 5.6-1.6 4-4 1.6 1.6-4z" />
        </svg>
      );
    case "graph":
      return (
        <svg {...common}>
          <circle cx="4" cy="4" r="1.7" />
          <circle cx="12" cy="4" r="1.7" />
          <circle cx="8" cy="12" r="1.7" />
          <path d="M5.7 4h4.6M4.8 5.5l2.4 4.7M11.2 5.5 8.8 10.2" />
        </svg>
      );
    case "terminal":
      return (
        <svg {...common}>
          <rect x="2.2" y="3" width="11.6" height="10" rx="1.6" />
          <path d="m5 6 2.2 2L5 10M8.6 10.4h3" />
        </svg>
      );
    case "bolt":
      return (
        <svg {...common}>
          <path d="M8.9 2.2 3.9 9h3.6l-.5 4.8L12.3 7H8.7l.2-4.8Z" />
        </svg>
      );
    default:
      return null;
  }
}

const contentY = [30, 50, 70];
const surfaceY = [20, 40, 60, 80];

const tubes = [
  { d: "M47.5 50 C38 50, 28 30, 17 30", dir: "l", live: false },
  { d: "M47.5 50 C38 50, 28 50, 17 50", dir: "l", live: false },
  { d: "M47.5 50 C38 50, 28 70, 17 70", dir: "l", live: false },
  { d: "M52.5 50 C62 50, 72 20, 83 20", dir: "r", live: false },
  { d: "M52.5 50 C62 50, 72 40, 83 40", dir: "r", live: true },
  { d: "M52.5 50 C62 50, 72 60, 83 60", dir: "r", live: false },
  { d: "M52.5 50 C62 50, 72 80, 83 80", dir: "r", live: false },
];

export function HeroGraph() {
  return (
    <div
      className="gw-hg"
      role="img"
      aria-label="A hub and spoke graph. The live graph of your.site sits at the center, connected by tubes to the content pages docs, pricing and changelog on the left, and to the agent surfaces discovery, graph, MCP and actions on the right. The graph tube is highlighted."
    >
      <span className="gw-hg__group gw-hg__group--left" aria-hidden="true">
        {graph.groups.content} <b>{graph.content.length}</b>
      </span>
      <span className="gw-hg__group gw-hg__group--right" aria-hidden="true">
        {graph.groups.surface} <b>{graph.surfaces.length}</b>
      </span>

      <svg
        className="gw-hg__edges"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        focusable="false"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="gw-tube-r"
            gradientUnits="userSpaceOnUse"
            x1="52"
            y1="0"
            x2="84"
            y2="0"
          >
            <stop offset="0" stopColor="rgba(243, 241, 231, 0.04)" />
            <stop offset="1" stopColor="rgba(243, 241, 231, 0.4)" />
          </linearGradient>
          <linearGradient
            id="gw-tube-l"
            gradientUnits="userSpaceOnUse"
            x1="48"
            y1="0"
            x2="16"
            y2="0"
          >
            <stop offset="0" stopColor="rgba(243, 241, 231, 0.04)" />
            <stop offset="1" stopColor="rgba(243, 241, 231, 0.4)" />
          </linearGradient>
          <linearGradient
            id="gw-tube-live"
            gradientUnits="userSpaceOnUse"
            x1="52"
            y1="0"
            x2="84"
            y2="0"
          >
            <stop offset="0" stopColor="rgba(201, 247, 90, 0.1)" />
            <stop offset="1" stopColor="rgba(201, 247, 90, 0.95)" />
          </linearGradient>
        </defs>

        {tubes.map((tube) => (
          <g
            key={tube.d}
            className={`gw-hg-tube ${tube.live ? "is-live" : ""}`}
          >
            <path
              d={tube.d}
              className="gw-hg-tube__body"
              stroke={
                tube.live
                  ? "url(#gw-tube-live)"
                  : tube.dir === "r"
                    ? "url(#gw-tube-r)"
                    : "url(#gw-tube-l)"
              }
            />
            <path
              d={tube.d}
              className="gw-hg-tube__core"
              stroke={
                tube.live ? "var(--gw-accent)" : "rgba(243, 241, 231, 0.42)"
              }
            />
          </g>
        ))}
      </svg>

      <span className="gw-hg__hub" aria-hidden="true">
        <span className="gw-hg__hub-ring" />
        <span className="gw-hg__hub-mark">
          <Mark size={30} />
        </span>
        <span className="gw-hg__dot gw-hg__dot--left" />
        <span className="gw-hg__dot gw-hg__dot--right" />
        <span className="gw-hg__hub-name">{graph.center}</span>
        <span className="gw-hg__hub-sub">{graph.hubSub}</span>
      </span>

      {graph.content.map((node, index) => (
        <span
          key={node.label}
          className="gw-hg__node gw-hg__node--content"
          style={{
            left: "var(--hg-content-x, 17%)",
            top: `${contentY[index]}%`,
          }}
          aria-hidden="true"
        >
          <span className="gw-hg__node-circle">
            <NodeIcon name={node.icon as IconName} />
          </span>
          <span className="gw-hg__node-name">{node.label}</span>
          <span className="gw-hg__node-sub">{node.type}</span>
        </span>
      ))}

      {graph.surfaces.map((node, index) => (
        <span
          key={node.label}
          className={`gw-hg__node gw-hg__node--surface ${
            node.label === "graph" ? "is-active" : ""
          }`}
          style={{
            left: "var(--hg-surface-x, 83%)",
            top: `${surfaceY[index]}%`,
          }}
          aria-hidden="true"
        >
          <span className="gw-hg__node-circle">
            <NodeIcon name={node.icon as IconName} />
          </span>
          <span className="gw-hg__node-name">{node.label}</span>
        </span>
      ))}
    </div>
  );
}
