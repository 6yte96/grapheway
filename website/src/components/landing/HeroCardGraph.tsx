export function HeroCardGraph() {
  return (
    <svg
      className="gw-hero__graph"
      viewBox="0 0 360 360"
      fill="none"
      role="img"
      aria-label="The live graph of your.site connected to the discovery, graph, MCP and actions endpoints."
    >
      <defs>
        <linearGradient
          id="gw-card-tube"
          gradientUnits="userSpaceOnUse"
          x1="104"
          y1="0"
          x2="300"
          y2="0"
        >
          <stop offset="0" stopColor="rgba(243, 241, 231, 0.05)" />
          <stop offset="1" stopColor="rgba(243, 241, 231, 0.5)" />
        </linearGradient>
        <linearGradient
          id="gw-card-tube-live"
          gradientUnits="userSpaceOnUse"
          x1="100"
          y1="0"
          x2="306"
          y2="0"
        >
          <stop offset="0" stopColor="rgba(201, 247, 90, 0.12)" />
          <stop offset="1" stopColor="rgba(201, 247, 90, 0.95)" />
        </linearGradient>
        <radialGradient id="gw-card-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="rgba(201, 247, 90, 0.14)" />
          <stop offset="1" stopColor="rgba(201, 247, 90, 0)" />
        </radialGradient>
      </defs>

      <circle cx="180" cy="180" r="150" fill="url(#gw-card-glow)" />

      <path
        d="M104 180 C150 180 210 42 296 42"
        stroke="url(#gw-card-tube)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M104 180 C150 180 210 136 296 136"
        stroke="url(#gw-card-tube)"
        strokeWidth="4"
      />
      <path
        d="M104 180 C150 180 210 230 296 230"
        stroke="url(#gw-card-tube-live)"
        strokeWidth="4"
      />
      <path
        d="M104 180 C150 180 210 324 296 324"
        stroke="url(#gw-card-tube)"
        strokeWidth="4"
      />

      <circle cx="305" cy="42" r="17" fill="#0d110e" stroke="rgba(243,241,231,.35)" />
      <g stroke="#c9cec3" strokeWidth="1" fill="none" strokeLinecap="round">
        <circle cx="305" cy="42" r="4.6" />
        <path d="m307.2 39.8-1.8 4.4-4.4 1.8 1.8-4.4z" />
      </g>
      <text x="305" y="72" textAnchor="middle" className="gw-card-node-label">
        discovery
      </text>

      <circle cx="305" cy="136" r="17" fill="#0d110e" stroke="rgba(201,247,90,.5)" />
      <g stroke="#c9f75a" strokeWidth="1" fill="none" strokeLinecap="round">
        <circle cx="302" cy="133" r="1.7" />
        <circle cx="308" cy="133" r="1.7" />
        <circle cx="305" cy="140" r="1.7" />
        <path d="M303.5 133h3M302.6 134.4l1.8 3.6M307.4 134.4l-1.8 3.6" />
      </g>
      <text x="305" y="166" textAnchor="middle" className="gw-card-node-label is-active">
        graph
      </text>

      <circle cx="305" cy="230" r="17" fill="#0d110e" stroke="rgba(243,241,231,.35)" />
      <g stroke="#c9cec3" strokeWidth="1" fill="none" strokeLinecap="round">
        <rect x="300" y="225" width="10" height="9" rx="1.4" />
        <path d="m302 227.5 1.8 1.6-1.8 1.6M305.6 230.8h2.8" />
      </g>
      <text x="305" y="260" textAnchor="middle" className="gw-card-node-label">
        mcp
      </text>

      <circle cx="305" cy="324" r="17" fill="#0d110e" stroke="rgba(243,241,231,.35)" />
      <g
        stroke="#c9cec3"
        strokeWidth="1"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m305.9 319.7-4.4 5.9h3.2l-.5 4.5 4.5-6h-3.2l.4-4.4z" />
      </g>
      <text x="305" y="352" textAnchor="middle" className="gw-card-node-label">
        actions
      </text>

      <text x="200" y="14" textAnchor="middle" className="gw-card-group">
        agent surface 4
      </text>

      <circle cx="88" cy="180" r="30" fill="#10150f" stroke="rgba(201,247,90,.5)" />
      <circle cx="88" cy="180" r="38" stroke="rgba(201,247,90,.22)" />
      <g transform="translate(74,166)">
        <path
          d="M13 14.6 5.6 7.4M13 14.6l8.6-7.8M13 14.6l8.4 7"
          stroke="#f3f1e7"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity=".85"
        />
        <circle cx="13" cy="14.6" r="3.1" fill="#c9f75a" />
        <circle cx="5.6" cy="7.4" r="1.8" fill="#f3f1e7" />
        <circle cx="21.6" cy="6.8" r="1.8" fill="#f3f1e7" />
        <circle cx="21.4" cy="21.6" r="1.55" fill="#f3f1e7" opacity=".72" />
      </g>
      <circle cx="118" cy="180" r="4" fill="#c9f75a" />
      <text x="88" y="232" textAnchor="middle" className="gw-card-group">
        your.site
      </text>
      <text x="88" y="247" textAnchor="middle" className="gw-card-group is-dim">
        live graph
      </text>
    </svg>
  );
}
