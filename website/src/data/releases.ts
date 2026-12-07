export type Release = {
  version: string;
  date: string;
  title: string;
  tag: string;
  summary: string;
  points: string[];
  href: string;
};

export const releases: Release[] = [
  {
    version: "v0.4.2",
    date: "December 2026",
    title: "Deno and Node hosts, robots honesty",
    tag: "PLATFORM",
    summary:
      "The demo core now ships Deno and Node self-host entries on the same host-neutral adapter: Deno.serve and node:http hand requests to the same routes, statuses, MCP surface and SSRF guard. The probe also honors robots.txt on its OpenAPI spec requests and reads wildcard rules per RFC 9309.",
    points: [
      "Added: deploy/deno/, a Deno entry on deploy/demo-core running the same core, routes and guards as the Vercel and Netlify entries. It ships as a self-contained main.js bundle with x-forwarded-for and socket fallback, a pinned origin, an Upstash store and a DoH resolver.",
      "Added: deploy/node/, a self-hosted Node 18+ and Bun server on node:http. The socket address is the client identity; x-forwarded-for is read only with GRAPHEWAY_DEMO_TRUST_PROXY=1 behind an overwriting proxy. It ships as a self-contained main.js bundle.",
      "Fixed: BUG-11, the OpenAPI spec probes now respect robots.txt, so a blanket disallow sends zero spec requests; BUG-12, wildcard rules such as /*.pdf$ and /*? are matched per RFC 9309 by both the probe and the audit reader.",
      "Changed: hosted demo on Vercel at mcp.grapheway.6yte96.me; the Cloudflare Worker was retired.",
      "Known issues, no P0/P1: Deno Deploy shuts down around April 2027; the Deno entry is a recipe, not the canonical host; BUG-17 and the viewer P3 test debt remain open.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.4.2",
  },
  {
    version: "v0.4.1",
    date: "December 2026",
    title: "Apache-2.0 and the multi-host demo",
    tag: "PLATFORM",
    summary:
      "The same host-neutral demo core now runs on Cloudflare, Vercel and Netlify, with an optional shared store for the daily budget and rate limit; the project moves to Apache-2.0 from this release.",
    points: [
      "License: Apache-2.0 from 0.4.1. 0.4.0 and earlier remain GPL-3.0. The package ships LICENSE and NOTICE; the repo adds CLA.md and TRADEMARK.md.",
      "Added: Vercel Functions and Netlify Functions entries on the same core; an optional Upstash Redis store for the cache, rate limit and daily budget; a bounded DoH resolver for the SSRF guard.",
      "Changed: with the shared store, the 300-crawl and 2,400-page daily budget and the 30/min per-client limit cover the whole host. Page bodies stay instance-local and never enter shared storage. Without a store, the budget stays per instance.",
      "Fixed: BUG-22 viewer cache key, BUG-23 trailing-dot SSRF, BUG-30 forged Netlify client IP, BUG-31 negative-cache bypass, BUG-32 cold shared-store page read, BUG-33/34/35 hardening, BUG-39 stale comment.",
      "Security: trailing-dot, private and metadata hosts are refused before any fetch; Netlify trusts context.ip, not a client-supplied header; the shared store never holds crawled HTML.",
      "Known issues, no P0/P1: BUG-11 (OpenAPI probes ignore robots, P2) and BUG-12 (robots wildcard over-block); BUG-17 (Worker get_page refusal message on a cross-origin URL); the viewer P3s BUG-25/26/27/29; BUG-36/37 (test debt); BUG-40 (adopters workflow, ops).",
      "Upgrade: `npx grapheway@latest`. The package API is unchanged; the demo gains two host recipes and the Apache-2.0 license.",
      "Verification: npm and the Cloudflare Worker are the product surfaces. The Vercel and Netlify live smoke and the `mcp.grapheway.6yte96.me` DNS are pending; those host entries are code-complete, not claimed live.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.4.1",
  },
  {
    version: "v0.4.0",
    date: "December 2026",
    title: "Open the graph, budget the host",
    tag: "PLATFORM",
    summary:
      "The hosted demo gets a real graph viewer, the full graph data surface and a fail-closed Free-plan budget, and the demo core moves behind one host-neutral adapter with a documented kill switch.",
    points: [
      "Viewer: `/graph?url=<site>` renders pages and links with search, a node drawer, path from the root, zoom and pan, and a copyable MCP client config. A cached target opens without a new crawl.",
      "The page reports its state honestly: `SNAPSHOT` with the 10-minute cache note, plus loading, offline and empty states, and nothing animates under reduced motion.",
      "Data routes on the demo, all with `?url=`: `/graph/v1/graph`, `/graph/v1/edges`, `/graph/v1/search`, `/graph/v1/path` and `/agent/info`, under the same SSRF, rate and cache rules.",
      "`createHostedDemo(adapter)` runs the same core on any host from `name`, `clientIp`, `origin`, `clock`, `store`, `waitUntil` and `resolveHost`. The Cloudflare entry is 26 lines and the core reads no host global.",
      "The budget is enforced before any fetch: 8 pages per crawl, depth 2, 3 concurrent, 8 s per fetch, a 15 s deadline, 300 crawls and 2,400 pages a day, 20 crawls per isolate, one crawl per target at a time, and a 60 s failure cache. Refusal is 503 with `retry-after`.",
      "The demo now crawls 8 pages per target, down from 12, and a crawl that misses 15 s returns 503 instead of a partial graph. An empty crawl is still the named 502.",
      "The root node id is `origin`. The old `origin/` id is a 404, and a site that links home gets one root fetch and one root node.",
      "Fixed: BUG-18 atomic page reservation, BUG-19 deadline `retry-after`, BUG-20 duplicate root, BUG-21 async `DemoStore`.",
      "Security: the SSRF guard is unchanged and re-proved, there is no new host and no paid plan, and `GRAPHEWAY_DEMO_DISABLED` returns 503 on every route.",
      "Known issues: BUG-11 (P2, OpenAPI probes ignore `robots.txt`), BUG-12 (P3, robots wildcard rules can over-block) and BUG-17 (P3, the Worker `get_page` can serve the same-origin page for a cross-origin URL). No P0 or P1 is open.",
      "Operator notes: BUG-22 keeps the raw `?url=` as the cache key, so a differently written URL can crawl the same site again. BUG-23, a trailing-dot host that slips past the SSRF check, is not reachable on this Cloudflare deploy; it is a hard gate before any Node or Bun entry. The budget is per isolate, not global.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.4.0",
  },
  {
    version: "v0.3.2",
    date: "December 3, 2026",
    title: "Honest failures, verified demo",
    tag: "STABILITY",
    summary:
      "The stabilization release. Probe and audit report failures instead of hiding them, fetches cannot hang and redirects cannot leave the site, and the hosted demo returns 502 instead of a graph of nothing, with one shared rate limit, an SSRF guard and a real manifest.",
    points: [
      "`probe` exits 1 and writes no export when no page was fetched. A dead host, a 404 root, a closed socket and a robots block are named by URL and reason; `allowEmpty: true` keeps the previous result shape.",
      "Fetches are bounded: a per-request timeout of 10 s and a whole-crawl deadline of 60 s, so a timeout is a named failure, not a hang, and `probe` reports the failed count with the first failed URL. Redirects are followed manually and cannot leave the crawled origin: a cross-origin hop is named, its target is never fetched or indexed, and same-origin redirects still work.",
      "`probe --port` and `gateway --port 0` bind the requested port and print the real listening port instead of the flag or a coerced 4321.",
      "The audit stops grading an empty graph as ready: a contentless surface is capped at 69 (grade C), and AI policy is split into declared and retrieval allowed, so blocking retrieval crawlers fails the check while a training block is only reported.",
      "Serving origin is separate from site identity. The gateway and probed snapshots advertise their own origin in discovery, the manifest and the SSE endpoint event, while `url` stays the site's identity and mounted sites are unchanged.",
      "Hosted demo: `/graph/v1` and `/mcp` share a 30/min per-IP budget with `retry-after` and `no-store`, the bucket map is bounded, and health, discovery, the manifest and `OPTIONS` stay unrated.",
      "Hosted demo: a target that fetched no page returns 502 with the URL and reason and is not cached, and `/agent` serves a real manifest plus the running version.",
      "SSRF guard: IPv4-mapped and translated addresses, NAT64 `64:ff9b::/96`, IPv6 loopback, ULA and link-local, and octal, decimal and short IPv4 forms are rejected. The markdown fallback never follows a redirect, and a non-loopback gateway resolves the target and refuses private addresses.",
      "BUG-16: the `/graph/v1/node` link advertised by the graph endpoint now resolves on the hosted demo.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.3.2",
  },
  {
    version: "v0.3.0",
    date: "November 27, 2026",
    title: "Production controls and a protocol spec",
    tag: "PRODUCTION",
    summary:
      "Actions can be authorized, rate limited, time limited and audited, graphs can be saved and reloaded, and the protocol now ships a spec and a conformance suite.",
    points: [
      "authorize hook for actions, with 401 and 403 responses.",
      "Rate limiting, body size caps, action timeouts and a concurrency cap.",
      "onAction audit hook. Nothing is stored by default.",
      "Graph persistence: serializeGraph, parseGraph and gateway --save.",
      "Protocol spec draft, JSON Schemas and npm run conformance.",
      "CLI --version and a migration guide.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.3.0",
  },
  {
    version: "v0.2.9",
    date: "November 26, 2026",
    title: "MCP annotations and trust surface",
    tag: "TRUST",
    summary:
      "Every built-in MCP tool now declares behavior hints, and the package ships a security policy, CodeQL and a packed install test.",
    points: [
      "readOnlyHint, destructiveHint, idempotentHint and openWorldHint on all built-in tools.",
      "Conservative defaults for custom actions, with per-action overrides.",
      "SECURITY.md threat model, included in the npm package.",
      "CodeQL and a packed npm install test in CI.",
      "Trust links for the MCP Registry, M8ven, Conduid and Glama.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.2.9",
  },
  {
    version: "v0.2.8",
    date: "November 24, 2026",
    title: "Snapshot source and capture time",
    tag: "FEATURE",
    summary:
      "Probed graphs now say where they came from and when they were captured, so an agent can tell the user it is quoting a snapshot, not the site's live state.",
    points: [
      "Graph metadata: `sourceUrl`, `capturedAt` and `snapshot: true`.",
      "`_meta` on search, node, neighbor and path results over HTTP and MCP.",
      "`refresh()` keeps the capture metadata current when the live graph is patched.",
      "SKILL.md tells agents to disclose when they are quoting a snapshot.",
      "No breaking changes. The new fields are additive.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.2.8",
  },
  {
    version: "v0.2.7",
    date: "November 23, 2026",
    title: "A README for humans",
    tag: "DOCS",
    summary:
      "A docs-only release. The README is now a 189-line plain-English overview; the deep technical guide moved to docs/technical-reference.md.",
    points: [
      "New README for a general audience.",
      "Technical detail preserved in the technical reference.",
      "The npm page shows the new overview.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.2.7",
  },
  {
    version: "v0.2.6",
    date: "November 23, 2026",
    title: "Hosted, zero-install MCP",
    tag: "INFRA",
    summary:
      "A public Cloudflare Worker that probes any website and serves the full MCP surface. The Official MCP Registry entry now lists both the npm stdio package and the hosted remote.",
    points: [
      "Hosted endpoint: /mcp?url=<site>.",
      "12-page crawl, robots-aware, 10-minute cache, rate-limited.",
      "Remote streamable-HTTP entry in the Official MCP Registry.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.2.6",
  },
  {
    version: "v0.2.5",
    date: "November 23, 2026",
    title: "Stdio MCP and the Official MCP Registry",
    tag: "FEATURE",
    summary:
      "`npx grapheway mcp --probe <url>` runs a local stdio MCP server. Grapheway is listed in the Official MCP Registry as io.github.6yte96/grapheway.",
    points: [
      "Stdio transport for Claude Desktop, Cursor, VS Code and Claude Code.",
      "`mcp-config --stdio` prints the exact client snippet.",
      "Official MCP Registry listing with mcpName and server.json.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.2.5",
  },
  // v0.2.4 and v0.1.0 were npm-only releases with no GitHub tag, so their
  // notes link to the changelog instead of a release page that does not exist.
  {
    version: "v0.2.4",
    date: "November 23, 2026",
    title: "Stdio MCP without hosting",
    tag: "FEATURE",
    summary:
      "`grapheway mcp` runs a local stdio server, so the MCP surface works in Claude Desktop, Cursor, VS Code and Claude Code with no port, daemon or account.",
    points: [
      "`grapheway mcp` speaks newline-delimited JSON-RPC over stdio, with `--probe`, `--config` and `--graph` sources.",
      "Protocol on stdout, logs on stderr.",
      "`mcp-config --stdio` prints the exact `npx` client snippet.",
      "Stdio tests cover initialize, tools/list and parse errors: 129 tests, 400 assertions.",
    ],
    href: "https://github.com/6yte96/grapheway/blob/main/CHANGELOG.md",
  },
  {
    version: "v0.2.3",
    date: "November 23, 2026",
    title: "One command and a public index",
    tag: "ADOPTION",
    summary:
      "The adoption release. `init` writes a working setup for Next.js, Express, Hono, node:http or static, `badge` publishes a readiness SVG, and a Web-standard Fetch adapter makes the surface portable.",
    points: [
      "`grapheway init` detects the framework, writes `grapheway.config.ts`, mounts the Next.js middleware and route handler or generates static compat files, probes a live site with `--url`, and never clobbers existing files by default.",
      "`grapheway badge` renders a self-contained SVG readiness badge, from an audit or a supplied score.",
      "`toFetchHandler` and `toNextHandler` serve the full surface on Next.js, Cloudflare Workers, Deno, Bun and edge runtimes, with a rewritten-path header so one route can serve the whole surface.",
      "`llms.txt` and `agents.txt` carry a visible agent access section with protocol attribution, opt out with `attribution: false`. `agents.json` and `/agent` expose `poweredBy`.",
      "A self-submitted adopters index lists sites with a public `/.well-known/agent` card, verified daily, with no visitor tracking.",
      "The landing page becomes a static agent surface and its own audit score rises from 14/100 to 70/100. Node engine lowered to >=20; 127 tests across 16 files.",
    ],
    href: "https://github.com/6yte96/grapheway/releases/tag/v0.2.3",
  },
  {
    version: "v0.1.0",
    date: "August 27, 2026",
    title: "The foundation",
    tag: "LAUNCH",
    summary:
      "The first release: a typed knowledge graph, a discovery manifest, an agent SDK and a drop-in HTTP surface, all in one package.",
    points: [
      "Typed graph model with nodes, edges, properties and versioning, plus live patching and structural diff.",
      "Discovery manifest for `/.well-known/agent`, and JSON-LD for Organization, WebSite and WebPage.",
      "`createGrapheway` serves 11 HTTP routes, including graph, node, edges, search, path, SSE events, the viewer and MCP.",
      "Adapters for `node:http`, Express and Hono.",
      "`grapheway/probe` crawls a site into a graph, detects OpenAPI specs and exports `graph.json` and `config.json`.",
      "CLI: probe, serve, gateway, audit, generate and mcp-config. 111 tests across 13 files.",
    ],
    href: "https://github.com/6yte96/grapheway/blob/main/CHANGELOG.md",
  },
];
