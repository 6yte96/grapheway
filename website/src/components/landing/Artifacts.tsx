import Link from "next/link";
import { NodeIcon } from "./HeroGraph";
import { graph } from "./content";

function MiniGraph() {
  return (
    <svg
      className="gw-art__graph"
      viewBox="0 0 220 132"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id="gw-mini-tube"
          gradientUnits="userSpaceOnUse"
          x1="110"
          y1="0"
          x2="190"
          y2="0"
        >
          <stop offset="0" stopColor="rgba(243, 241, 231, 0.06)" />
          <stop offset="1" stopColor="rgba(243, 241, 231, 0.5)" />
        </linearGradient>
      </defs>
      <path
        d="M104 66 C82 66 62 30 38 30"
        stroke="url(#gw-mini-tube)"
        strokeWidth="2.5"
      />
      <path
        d="M104 66 C86 66 66 66 42 66"
        stroke="url(#gw-mini-tube)"
        strokeWidth="2.5"
      />
      <path
        d="M104 66 C82 66 62 102 38 102"
        stroke="url(#gw-mini-tube)"
        strokeWidth="2.5"
      />
      <g transform="translate(21,21) scale(0.72)" stroke="#c9cec3" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d="M4 2.2h5.1l3 3v8.6H4z" />
        <path d="M9.1 2.2v3h3M6 8h4M6 10.5h4" />
      </g>
      <g transform="translate(21,57) scale(0.72)" stroke="#c9cec3" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d="M8.6 2.2h5.2v5.2l-6.2 6.2-5.2-5.2 6.2-6.2Z" />
        <circle cx="11.2" cy="4.8" r=".9" />
      </g>
      <g transform="translate(21,93) scale(0.72)" stroke="#c9cec3" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d="M5.6 4h7.8M5.6 8h7.8M5.6 12h7.8" />
        <circle cx="2.8" cy="4" r=".8" />
        <circle cx="2.8" cy="8" r=".8" />
        <circle cx="2.8" cy="12" r=".8" />
      </g>
      <circle cx="30" cy="30" r="11" fill="#0d110e" stroke="rgba(243,241,231,.3)" />
      <circle cx="30" cy="66" r="11" fill="#0d110e" stroke="rgba(243,241,231,.3)" />
      <circle cx="30" cy="102" r="11" fill="#0d110e" stroke="rgba(243,241,231,.3)" />
      <circle cx="110" cy="66" r="17" fill="var(--gw-accent)" stroke="rgba(201,247,90,.6)" />
      <circle cx="110" cy="66" r="23" stroke="rgba(201,247,90,.25)" />
      <path
        d="M104 66 96 58M104 66l10-9M104 66l9.6 8.4"
        stroke="#0a0c06"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="104" cy="66" r="2.4" fill="#0a0c06" />
      <circle cx="127" cy="66" r="2.4" fill="var(--gw-accent)" />
      <rect
        x="146"
        y="56"
        width="62"
        height="20"
        rx="10"
        stroke="rgba(201,247,90,.4)"
        fill="rgba(201,247,90,.08)"
      />
      <text
        x="177"
        y="69"
        textAnchor="middle"
        fill="var(--gw-accent)"
        fontSize="8"
        fontFamily="var(--gw-mono)"
      >
        graph_search
      </text>
    </svg>
  );
}

export function HeroArtifacts() {
  return (
    <div className="gw-hero__artifacts" aria-hidden="true">
      <div className="gw-art">
        <div className="gw-art__card gw-art__card--content">
          {graph.content.map((node) => (
            <span className="gw-art__row" key={node.label}>
              <span className="gw-art__rowicon">
                <NodeIcon name={node.icon as "page"} />
              </span>
              <b>{node.label}</b>
              <small>{node.type}</small>
            </span>
          ))}
        </div>
        <p className="gw-art__label">
          <b>Your content</b>
          <span>Stays yours</span>
        </p>
      </div>

      <div className="gw-art gw-art--center">
        <div className="gw-art__card gw-art__card--graph">
          <MiniGraph />
        </div>
        <p className="gw-art__label">
          <b>Live graph</b>
          <span>Search and path</span>
        </p>
      </div>

      <div className="gw-art">
        <div className="gw-art__card gw-art__card--agent">
          <span className="gw-art__head">
            mcp <i>/</i> tools/list
          </span>
          <span className="gw-art__row">
            <span className="gw-art__dot" />
            <b>graph_node</b>
          </span>
          <span className="gw-art__row">
            <span className="gw-art__dot" />
            <b>graph_search</b>
          </span>
          <span className="gw-art__row">
            <span className="gw-art__dot" />
            <b>check_status</b>
            <small>your action</small>
          </span>
          <span className="gw-art__chip">Open MCP</span>
        </div>
        <p className="gw-art__label">
          <b>Agent surface</b>
          <span>Any MCP client</span>
        </p>
      </div>
    </div>
  );
}

export function ArtLink() {
  return (
    <svg className="gw-art__flow" viewBox="0 0 80 16" fill="none" aria-hidden="true">
      <line
        x1="2"
        y1="8"
        x2="66"
        y2="8"
        stroke="rgba(243, 241, 231, 0.35)"
        strokeWidth="2"
        strokeDasharray="0.1 6"
        strokeLinecap="round"
      />
      <path d="m73 8-7-4.2v8.4z" fill="var(--gw-accent)" opacity=".85" />
    </svg>
  );
}

export function AskArt() {
  return (
    <div className="gw-art">
      <div className="gw-art__card gw-art__card--ask">
        <p className="gw-art__quote">&ldquo;What changed in pricing?&rdquo;</p>
        <span className="gw-art__chip">graph_search</span>
      </div>
      <p className="gw-art__label">
        <b>The agent asks</b>
        <span>In its own words</span>
      </p>
    </div>
  );
}

export function GraphArt() {
  return (
    <div className="gw-art">
      <div className="gw-art__card gw-art__card--graph">
        <MiniGraph />
      </div>
      <p className="gw-art__label">
        <b>The graph answers</b>
        <span>Nodes, edges, actions</span>
      </p>
    </div>
  );
}

export function CiteArt() {
  return (
    <div className="gw-art">
      <div className="gw-art__card gw-art__card--cite">
        <span className="gw-art__row">
          <span className="gw-art__dot" />
          <b>pricing</b>
        </span>
        <span className="gw-art__row">
          <span className="gw-art__dot" />
          <b>changelog</b>
          <small>v2</small>
        </span>
        <span className="gw-art__chip">Snapshot 09:14</span>
      </div>
      <p className="gw-art__label">
        <b>The answer cites</b>
        <span>Path and snapshot</span>
      </p>
    </div>
  );
}
