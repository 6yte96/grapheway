# Changelog

All notable changes to Grapheway will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.3] - 2026-12-07

### Changed

- The README, on GitHub and npm, now leads with AI visibility: the customer
  problem, the three parts (discovered, represented, recommended), the audit
  and the public 30-site readiness index. It documents the 0.4 route table,
  the host entries and the Vercel demo, and removes the retired Worker URL.
  No runtime change.

## [0.4.2] - 2026-12-07

### Added

- `deploy/deno/`: a Deno entry on `deploy/demo-core`. `Deno.serve` hands the
  request to the same routes, statuses, MCP surface and SSRF guard; the entry
  maps `x-forwarded-for` and the socket address, the pinned origin, the Upstash
  store and the DoH resolver. It is a recipe: Deno Deploy shuts down around
  April 2027, and the entry remains for self-hosted Deno.
- `deploy/deno/main.js`: the committed, self-contained bundle of `entry.ts`.
  `bun run build:deno` regenerates it and `bun run check:deno` fails when it is
  stale. It runs on Deno with no import map, no `--sloppy-imports` and no
  `node_modules`.
- `deploy/node/`: a self-hosted Node and Bun entry on `deploy/demo-core`.
  `node:http` serves the same routes, statuses, MCP surface and SSRF guard; the
  server writes the socket address as the client identity (or a forwarded IP
  only when `GRAPHEWAY_DEMO_TRUST_PROXY=1`), and the adapter reads the pinned
  origin, the Upstash store and the DoH resolver.
- `deploy/node/main.js`: the committed, self-contained bundle of `entry.ts`.
  `bun run build:node` regenerates it and `bun run check:node` fails when it is
  stale. `node main.js` needs Node 18 or newer and no `node_modules`.
- The host contract suite runs the same assertions for Deno and Node as Vercel
  and Netlify: routes, statuses, SSRF, viewer, MCP, rate bucket, budget and
  kill switch.

### Fixed

- BUG-11: the OpenAPI spec probes now pass the same robots check as a page. A
  site that serves `Disallow: /` receives zero spec requests, not twelve.
- BUG-12: one RFC 9309 matcher serves the probe and the audit reader, so
  wildcard rules (`/*.pdf$`, `/*?`, `$` anchors) no longer over-block in the
  audit or under-match in the crawler.

### Changed

- The hosted demo moved from the Cloudflare Worker to Vercel at
  `https://mcp.grapheway.6yte96.me`; the project's Worker was retired. The
  demo uses the in-process memory store, so its daily budget and rate limit are
  per instance.
- `deploy/vercel`: the Edge entry is prebuilt into `api/handler.js` because
  Vercel uploads only the project directory. `bun run check:edge` fails when the
  bundle is stale.
- The website moved to the separate `6yte96/grapheway-website` project at
  `https://grapheway.6yte96.me/`. This repository no longer builds or versions
  the site; GitHub Pages now deploys only a redirect from the old project URL,
  since Pages cannot emit an HTTP 301. Every canonical site link in the README,
  `SKILL.md`, `package.json`, `server.json`, the technical reference and the
  generated bundles points at the new domain.

## [0.4.1] - 2026-12-06

### Vercel and Netlify hosts, shared KV/Upstash state

#### Added
- `deploy/vercel/`: a Vercel Edge entry on `deploy/demo-core`. One rewrite
  carries the original path in `__gw_path`, and the entry restores it before
  routing, so `?url=` and a POST body survive the `/api` prefix. Environment
  parsing, the pinned origin and the kill switch match the Worker.
- `deploy/netlify/`: a Netlify Functions v2 entry with one `config = { path:
  "/*" }` function. `context.ip` is the trusted identity; a client-supplied
  forwarding header cannot choose its own rate bucket.
- `deploy/shared/`: shared-building blocks for both entries and for future
  hosts. `resolveHost` resolves a target over DNS-over-HTTPS (2 s abort, every
  trailing dot stripped) before a crawl, and the store has an in-process
  implementation plus an Upstash Redis REST implementation.
- The Upstash store holds snapshots, negative-cache entries, rate buckets and
  daily budget counters, and reserves a page atomically before an expensive
  read. Crawled page bodies stay instance-local and are never written to the
  shared store.
- With a shared store selected, the 300-crawl and 2,400-page daily budgets bind
  the whole host and the 20-crawl per-instance backstop is skipped. Without one,
  every number is per instance and the docs say so.
- Host matrix tests cover both entries, the shared store, the DoH resolver, the
  rewrite, forged forwarding headers, cold shared-store reads and a
  non-numeric counter.

#### Fixed
- BUG-22: the snapshot, negative-cache and page-body keys share one canonical
  target, so `?url=` spellings that differ only in case, default port, fragment
  or trailing slashes reuse one crawl instead of starting another.
- BUG-23: a trailing-dot FQDN is rejected by the SSRF check instead of reaching
  a resolver, and every trailing dot is stripped before the guard runs.
- BUG-30: the Netlify entry takes the platform-provided `context.ip` and deletes
  the client-supplied internal header, so a forged `x-netlify-client-ip` or
  `x-nf-client-connection-ip` cannot pick a fresh 30/min bucket.
- BUG-31: `canonicalTarget` strips trailing dots and an empty query delimiter,
  so `https://site.example.` and `https://site.example?` share the snapshot and
  the 60 s negative cache with `https://site.example`.
- BUG-32: a cold shared-store instance reserves one page from `dailyPages`
  before a live `resources/read` fetch; an exhausted budget is a `503` with
  `retry-after` and no outbound fetch. A failed read refunds the slot.
- BUG-33: every consumed store counter is validated; a non-numeric value fails
  closed with a `503` instead of producing an undefined budget.
- BUG-34: a stalled DNS-over-HTTPS lookup aborts at 2 s instead of holding the
  crawl open.
- BUG-35: the deploy docs name Upstash Redis as the live shared store and the
  legacy Vercel KV names as compatibility only. Vercel KV was sunset into
  Upstash Redis in December 2024.

#### Changed
- License: Apache-2.0 from 0.4.1; 0.4.0 and earlier remain GPL-3.0.
- The demo store seam accepts synchronous or asynchronous methods, so the
  shared store typechecks without a cast.

#### Notes
- Vercel and Netlify are **recipes**, not canonical deployments. Both are
  founder-only to deploy, both are unverified on a live account at this cut,
  and the canonical URL stays on the Cloudflare custom domain.
- A selected store with a missing URL or token fails closed on the first
  expensive route; it never silently falls back to memory.

## [0.4.0] - 2026-12-03

### Host-agnostic demo, Cloudflare parity, Free-plan budget

#### Added
- `deploy/demo-core/`: `createHostedDemo(adapter)` returns a Web-standard
  `fetch(Request)`. One five-capability adapter (`clientIp`, `origin`, `clock`,
  `store`, optional `waitUntil`/`resolveHost`) plus a name. The core reads no
  environment, binding, process or host global; the Worker entry is 26 lines.
- The cache now holds a serializable snapshot (`{graph, config, expiresAt}`),
  never a live agent. Crawled page bodies are cached beside it for markdown
  reads.
- Cloudflare Worker env: `GRAPHEWAY_DEMO_ORIGIN` (pinned public origin; default
  the current `workers.dev` URL), `GRAPHEWAY_DEMO_DAILY_CRAWLS` (300),
  `GRAPHEWAY_DEMO_DAILY_PAGES` (2400), `GRAPHEWAY_DEMO_ISOLATE_CRAWLS` (20) and
  `GRAPHEWAY_DEMO_DISABLED` (kill switch: `503` with `retry-after`).
- Demo budget, fail-closed: 8 pages per crawl, depth 2, 3 concurrent fetches,
  8 s per fetch, 15 s whole-crawl deadline, single-flight per target, 60 s
  negative cache, 40 snapshots, per-isolate daily caps, `503` with `retry-after`
  on exhaustion, and a store error treated as exhausted.
- Adapter tests: the 17-test 0.3.2 Worker parity suite (including the five
  BUG-16 node-route tests) now runs on a fake adapter, plus budget,
  kill-switch, snapshot and env tests.
- The `/graph/v1/node?url=<site>&id=<node-id>` route advertised by `/graph/v1`
  is preserved in the core; it shares the per-IP budget and returns the same
  node shape, 404 and named 502.

#### Hosted demo — visual graph viewer

- `GET /graph?url=<site>` serves a self-contained interactive viewer from the
  same cached snapshot: pages and edges as a force layout, keyboard search, a
  node drawer with properties, neighbors and the path from the root, zoom and
  pan, and a copyable MCP client config.
- The viewer reuses the existing engine (`buildViewerHtml` and `ViewerOptions`).
  The mounted-site `VIEWER_HTML` stays byte-identical; only the hosted page gets
  its own chrome and enhancement script.
- New demo data routes, all taking `?url=<site>`: `/graph/v1/graph`,
  `/graph/v1/edges`, `/graph/v1/search`, `/graph/v1/path` and `/agent/info`.
  `/graph/v1` and `/graph/v1/node` keep their 0.3.2 shape.
- The page reports `SNAPSHOT` with the 10-minute cache note, plus loading,
  offline and empty states. It supports keyboard navigation, touch pan and
  pinch, and reduced motion. A cached target never re-crawls.
- The viewer page and its routes share the existing SSRF check before any
  fetch, the 30/min per-client rate limit, the 8-page and 15 s crawl budget, the
  60 s negative cache and the snapshot cache. Refusal is `503` with
  `retry-after`; an empty crawl stays the named `502`.

#### Changed
- The hosted demo crawls **8** pages per target, down from 12.
- The crawler's `maxPages` is now a hard cap: it reserves slots for in-flight
  fetches instead of overshooting by up to `concurrency - 1`.
- A crawl that misses the 15 s deadline returns `503` instead of a partial
  graph. Empty crawls keep the named `502`.

#### Fixed
- BUG-18: page slots are reserved atomically before a crawl, so two concurrent
  targets cannot spend the same page or overspend a daily page budget. Unused
  slots are refunded.
- BUG-19: a deadline refusal is not negative-cached. `retry-after` (15 s) and
  the next refusal agree, instead of a `502` from the failure cache.
- BUG-20: the crawler keys the root once (`origin`), so a nav link to `/` no
  longer fetches and adds a second root node. Graph ids for the root lose the
  trailing slash.
- BUG-21: `DemoStore` accepts sync or async methods (`MaybePromise`), so the
  shared-store seam typechecks. No runtime change.

#### Notes
- Cloudflare stays on Free. There is no shared counter, so every budget is per
  isolate; this is not a global budget. The kill switch and account-usage
  monitoring are the real controls. See `deploy/cloudflare-worker/README.md`.

## [0.3.2] - 2026-12-03

### Day-1 batch — probe and audit honesty (BUG-01, 02, 03, 04, 06)

#### Fixed
- `probe` exits `1` and writes no export when no page could be fetched. A dead
  host, a 404 root, a closed socket and a robots block are reported by URL and
  reason. `probeSite` throws `ProbeZeroPagesError`; pass `allowEmpty: true` for
  the previous result shape.
- Crawler fetches have a per-request timeout (default 10 s) and a whole-crawl
  deadline (default 60 s). Robots and OpenAPI probes use the same bounds. A
  timeout is a named failure, not a hang, and `probe` reports the failed count
  with the first failed URL.
- The crawler follows redirects manually and refuses to leave the crawled
  origin. A cross-origin hop is a named failure and its target is never fetched
  or indexed. Same-origin redirects still work.
- `probe --port` binds the requested port and the banner prints the listening
  port instead of the flag.
- `scripts/conformance.mjs` bounds every request (10 s) and the whole run
  (30 s), runs the checks concurrently, and exits non-zero on a silent host
  instead of hanging.
- `grapheway audit` no longer grades a graph with no content as ready: the graph
  check requires two linked page nodes or a manifest section with an item, and a
  contentless surface is capped at 69 (grade C). The AI policy is split into
  "declared" and "retrieval allowed", so blocking every retrieval crawler fails
  the readiness check while a training block is reported as information.
- A probe graph with zero pages no longer claims snapshot provenance.

Sites that read `A` on an empty graph will drop. That is the fix.

### Day-3 batch — serving origin, hosted demo, SSRF (BUG-05, 07, 08, 10)

#### Added
- `serveOrigin` option and `setServeOrigin()` on `createGrapheway`. The gateway
  and probed snapshots use their own origin for discovery, the manifest and the
  SSE endpoint event. `site.url` stays the site's identity, and mounted sites
  are unchanged (the option defaults to `config.url`).

#### Fixed
- Hosted demo: `/graph/v1` and `/mcp` share a 30/min per-IP budget and return
  `429` with `retry-after`; the bucket map is bounded. Health, discovery, the
  manifest and `OPTIONS` stay unrated.
- Hosted demo: a target that fetched no page returns `502` with the URL and
  reason instead of a `200` one-node graph, and is not cached. Same rule as
  `probe` (BUG-01); the demo cannot present a graph of nothing as success.
- Hosted demo: `/agent` serves a real manifest, discovery and health report
  `GRAPHEWAY_VERSION`, and the health object points at the manifest.
- Hosted demo SSRF guard: IPv6 loopback, ULA, link-local, IPv4-mapped and more
  reserved IPv4 ranges are rejected, including the NAT64 well-known prefix
  `64:ff9b::/96`; the markdown fallback never follows a redirect. The README now
  states the guard is best effort and that Cloudflare's egress rules are the
  primary control.
- `gateway --probe` on a non-loopback bind resolves the target and refuses
  private addresses; a loopback-only gateway can still probe an intranet.
- `probe --port 0` and `gateway --port 0` ask the OS for an ephemeral port and
  the banner prints the bound port instead of coercing `0` to `4321`.

## [0.3.0] - 2026-11-27

Production controls, persistence, a protocol spec and a conformance suite.

### Added
- `authorize(action, args, ctx)` hook, called before every action. Returns a
  boolean or `{ allowed, status, reason }`. Denials return 401 or 403.
- In-process rate limiting. Default 600 requests per minute per client key,
  429 with `retry-after`, and `rateLimit: false` to disable.
- `maxBodyBytes`, default 1 MiB. The Node and Fetch adapters return 413
  before parsing, and the handler checks declared `content-length`.
- `actionTimeoutMs`, default 10 seconds. Overruns return 504.
- `maxConcurrentActions`, default unlimited. Over-limit calls return 503
  without queueing.
- `onAction` audit hook with action, outcome, status, duration, client key
  and MCP annotations. Grapheway stores nothing.
- Graph persistence: `serializeGraph`, `parseGraph`, `parseStoredGraph`, and
  `grapheway gateway --probe <url> --save <file>`.
- Protocol spec draft in `docs/spec`, with JSON Schemas for discovery,
  manifest and graph.
- Migration guide: 0.2.x upgrade, `llms.txt` mapping, framework matrix.
- Conformance suite: `npm run conformance -- <base-url>` checks discovery,
  manifest, graph, search, MCP and actions.
- CLI `--version`, `-v` and `version`.

### Changed
- MCP tool failures return `isError: true` results instead of JSON-RPC
  errors.
- Discovery reports `auth: "custom"` when an `authorize` hook is installed.
- `gateway --graph <file>` validates the file with clear errors.
- Test count: 170 tests, 491 assertions.

No breaking changes.

## [0.2.9] - 2026-11-26

Trust and directory release.

### Added
- MCP tool annotations on every built-in tool: `readOnlyHint`,
  `destructiveHint`, `idempotentHint` and `openWorldHint`.
- Conservative annotations for custom actions, with per-action overrides.
- Built-in annotations are preserved when a site overrides a built-in action
  schema.
- `SECURITY.md` with a threat model, reporting process and package inclusion.
- CodeQL workflow and a packed npm install smoke test in CI.
- README trust section, 30-second probe proof, and MCP Registry, M8ven,
  Conduid and Glama links.

### Changed
- README commands use `npx -y grapheway@latest`.
- Test count: 130 tests, 413 assertions.

No breaking changes.

## [0.2.8] - 2026-11-24

Snapshot provenance — requested in [Discussion #2](https://github.com/6yte96/grapheway/discussions/2).

### Added
- Probed graphs now carry `meta: { sourceUrl, capturedAt, snapshot: true }`.
- `graph/v1/search`, `graph/v1/node`, `graph/v1/edges` and `graph/v1/path`
  return `_meta` with the source URL and capture time.
- The MCP `graph_search`, `graph_node`, `graph_neighbors` and `graph_path`
  tools return the same `_meta`.
- `createProbeAgent().refresh()` keeps the capture metadata current when the
  live graph is patched.
- SKILL.md tells agents to disclose when they are quoting a snapshot.

No breaking changes. The new fields are additive.

## [0.2.7] - 2026-11-23

Documentation release. No runtime behavior changes.

### Changed
- README rewritten for a general audience: 189 lines, a plain-English value
  proposition, definitions for MCP and knowledge graph, three try-it paths,
  and a short FAQ. The previous deep reference lives at
  `docs/technical-reference.md`.
- The package README is synced so the npm page shows the new overview.
- Version-only update so npm picks up the new README.

## [0.2.6] - 2026-11-23

The zero-install release — a hosted remote MCP endpoint.

### Added
- **Hosted MCP on Cloudflare Workers**:
  `https://grapheway-mcp.usmani3923.workers.dev/mcp?url=https://expressjs.com`.
  Probes any public site (12 pages, robots-aware, 10-minute cache, rate-limited)
  and serves the full graph + actions + resources surface. Source in
  `deploy/cloudflare-worker/`.
- **Remote MCP Registry entry** — the same `server.json` now lists a
  `streamable-http` remote with a `{url}` variable, alongside the stdio package.
- The website, `llms.txt`, `agents.json` and launch copy point at the hosted demo.

## [0.2.5] - 2026-11-23

The registry release — discoverable by MCP clients that query the official index.

### Added
- `mcpName: io.github.6yte96/grapheway` in the package metadata.
- `server.json` validated against the Official MCP Registry schema, listing the
  stdio transport (`npx -y grapheway mcp --probe <url>`).
- `bun run mcp:validate` and `bun run mcp:publish` helper scripts.

## [0.2.4] - 2026-11-23

The universal-client release — stdio MCP, so no hosting is required.

### Added
- **`grapheway mcp`** — a stdio MCP server over newline-delimited JSON-RPC.
  Accepts `--probe <url>`, `--config <file>` or `--graph <file>`. Protocol
  on stdout, logs on stderr. Works in Claude Desktop, Cursor, VS Code and
  Claude Code without a port, daemon or account.
- **`grapheway mcp-config --stdio`** — prints the exact `npx` client snippet.
- Stdio tests (initialize, tools/list, parse errors): 129 tests, 400 assertions.

## [0.2.3] - 2026-11-23

The adoption release — one command, a public index, and a Web-standard adapter.

### Added

#### CLI (`grapheway/cli`)
- **`grapheway init`** — detects Next.js / Express / Hono / node:http / static,
  writes `grapheway.config.ts`, mounts the Next.js middleware + route handler,
  or generates the static compat files. `--url` probes a live site and writes a
  real config; `--force` overwrites; existing files are never clobbered by default.
- **`grapheway badge`** — self-contained SVG agent-readiness badge, with
  `--url` (run the audit), `--score`, `--label`, `--value`, `--out`, `--md`.

#### Web (`grapheway/web`)
- **`toFetchHandler` / `toNextHandler`** — Web-standard Fetch adapter for
  Next.js App Router, Cloudflare Workers, Deno, Bun and edge runtimes.
  Supports a rewritten-path header so one route can serve the whole surface.
- MCP `initialize` now returns server `instructions` with the graph-first
  workflow and the `npx grapheway init` adoption path.

#### Protocol surfaces
- `llms.txt` and `agents.txt` now include a visible "Agent access" section:
  protocol attribution and the one-command install path. Opt out with
  `attribution: false`.
- `agents.json` / `/agent` manifests expose `poweredBy`.
- The graph viewer carries a visible "powered by grapheway" link.

#### Distribution
- `website/public/adopters.json` — a self-submitted registry of sites that
  publish an agent surface, with a daily verifier that checks only each site's
  public `/.well-known/agent` card (no visitor tracking).
- Live adoption index at `/adopters/` with GitHub stars and npm downloads.
- The landing page is now a static agent surface: `/.well-known/agent`,
  `llms.txt`, `agents.json`, `robots.txt`, `sitemap.xml`, JSON-LD and
  `.nojekyll`; its own audit score rises from 14/100 to 70/100.
- Launch planning and article drafts.
- GitHub CI matrix (typecheck, tests, build, Node 20 smoke test).

### Changed
- Node engine lowered from `>=22` to `>=20`.
- Package homepage points at the landing page; keywords expanded for
  agent-ready / AX / A2A / llms.txt discovery.
- Test count: 127 tests across 16 files.

## [0.1.0] - 2026-08-27

Initial release — the foundation.

### Added

#### Core (`grapheway`)
- Knowledge graph model: typed nodes, typed edges, properties, versioning
- Graph operations: `createGraph`, `addNode`, `addEdge`, `removeNode`, `removeEdge`
- Live patching: `applyPatch` / `applyPatches` with structural validation
- Structural diff: `diffGraphs` computes minimal patch set between snapshots
- Discovery manifest: agent card for `/.well-known/agent`
- JSON-LD serialization: Schema.org `Organization`, `WebSite`, `WebPage`

#### Web Runtime (`grapheway/web`)
- Drop-in agent endpoint: `createGrapheway(config, options)`
- 11 HTTP routes: discovery, graph, node, edges, search, path, graph dump, SSE events, viewer, agent API, MCP
- Framework adapters: `node:http`, Express, Hono
- MCP server: spec-aligned streamable HTTP (`/mcp`)
- Interactive graph viewer: `GET /graph` — self-contained force-layout UI with search, path inspector, realtime SSE, filters
- Live graph updates: `patchGraph()` pushes diffs to SSE subscribers
- GEO injection: `injectHead()` adds JSON-LD + semantic metadata

#### Probe (`grapheway/probe`)
- Website crawling: robots.txt-respecting, same-origin, configurable depth/pages
- Knowledge extraction: navigation, headings, links, content → typed graph nodes
- OpenAPI detection: specs → typed `api` nodes with method, path, summary, tags
- Local serving: full agent surface via `serveProbed` / `createProbeAgent`
- Export: `graph.json` + `config.json` via `exportProbed`
- Provenance: every edge tagged as `extracted` / `inferred` / `ambiguous`

#### Agent SDK (`grapheway/agent`)
- Typed `GraphewayClient`: discovery, graph traversal, search, pathfinding, actions, content
- Realtime subscription: `subscribeGraph()` streams patches to local graph
- Full graph fetch: `getGraph()`
- Agent skill: `SKILL.md` teaches AI agents to use graph endpoints

#### CLI (`grapheway/cli`)
- `grapheway gateway` — server-centric: holds a graph, answers agents over MCP
  - `--probe <url>` — crawl and hold
  - `--config <file>` — config-defined graph
  - `--graph <file>` — pre-exported graph
  - `--refresh <hours>` — re-crawl on schedule, patch live graph
- `grapheway mcp-config` — prints MCP client config for Claude/Cursor/VS Code
- `grapheway probe <url>` — convert any site into a graph
- `grapheway serve` — serve from config
- `grapheway audit <url>` — agent-readiness audit (0–100 score)
- `grapheway generate` — legacy static files (llms.txt, robots.txt, sitemap.xml)

#### Compat (`grapheway/compat`)
- Optional legacy files: `llms.txt`, `agents.txt`, `robots.txt`, `sitemap.xml`
- Decoupled from core runtime

#### Infrastructure
- Monorepo with Bun workspaces
- esbuild-based build pipeline (JS bundles + `.d.ts`)
- GitHub Actions: build-dev (dev branch) + publish (main branch)
- 111 tests across 13 files
- GPL-3.0 license
