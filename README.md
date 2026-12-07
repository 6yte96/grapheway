# grapheway

**Get recommended by AI agents, correctly.**

[![npm version](https://img.shields.io/npm/v/grapheway?color=0b0e15)](https://www.npmjs.com/package/grapheway)
[![npm downloads](https://img.shields.io/npm/dm/grapheway?color=0b0e15)](https://www.npmjs.com/package/grapheway)
[![agent-ready sites](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fgrapheway.6yte96.me%2Fadopters.json&query=%24.total&label=agent-ready%20sites&color=0b0e15)](https://grapheway.6yte96.me/adopters/)
[![license](https://img.shields.io/badge/license-Apache--2.0-0b0e15)](https://github.com/6yte96/grapheway/blob/main/LICENSE)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-listed-0b0e15)](https://registry.modelcontextprotocol.io/?q=grapheway)
[![Security policy](https://img.shields.io/badge/security-policy-0b0e15)](https://github.com/6yte96/grapheway/blob/main/SECURITY.md)
[![CodeQL](https://github.com/6yte96/grapheway/actions/workflows/codeql.yml/badge.svg)](https://github.com/6yte96/grapheway/actions/workflows/codeql.yml)
[![6yte96/grapheway MCP server](https://glama.ai/mcp/servers/6yte96/grapheway/badges/score.svg)](https://glama.ai/mcp/servers/6yte96/grapheway)

**Current release:** [`v0.4.3`](https://github.com/6yte96/grapheway/releases/tag/v0.4.3) · [npm](https://www.npmjs.com/package/grapheway) · [version.json](https://grapheway.6yte96.me/version.json) · [changelog](https://github.com/6yte96/grapheway/blob/main/CHANGELOG.md)

Your customers ask AI before they visit your site. The assistant answers from
whatever it can find, often a stale scrape that misses current pricing, shipped
features and the page that would have won the recommendation.

Grapheway makes your site legible to those agents. One config publishes an open
discovery card, a live typed graph with provenance, ranked search, auditable
paths and callable actions, all over plain HTTP and a native MCP endpoint.
Agents find the right page, read facts from your source, show the route they
walked, and recommend you from evidence instead of a guess.

Zero runtime dependencies. No account, no API key, no paid crawler, no
telemetry.

---

## AI answers are your new front page

A customer asks which tool fits, what a plan includes, or how installation
works. The assistant answers before the customer opens a browser. Most of the
time it scraped your pages, guessed which parts matter, and filled the gaps
itself.

That guess becomes your reputation for that customer. Three failures repeat:

- **A stale scrape** teaches the assistant last quarter's pricing.
- **A thin page** teaches it that you do not offer a feature you shipped months
  ago.
- **A missing page** teaches it to recommend your competitor instead.

You never see the question. You never see the mistake. The customer just hears
a wrong answer with your name attached. Support teams meet it first, in tickets
that open with a screenshot of a chat window.

## Visibility has three parts

**Discovered.** An agent finds the right page without guessing a URL. It checks
one standard place and learns what your site offers and where the next endpoint
is. In Grapheway that place is `/.well-known/agent`.

**Represented.** The agent reads your content as structured knowledge. Pages and
sections are typed nodes. Links are edges with a source and a confidence. Prices,
limits and dates come from your content, not from a copy someone scraped last
month.

**Recommended.** The agent can point at the exact pages behind its answer and
show the path it walked. A confident answer with a traceable path beats a
confident answer with nothing behind it. That traceability is the difference
between a recommendation and a rumor.

A site can have good content and still fail all three. Content written for
people often hides the facts agents need inside menus, tabs and scripts. Search
engines spent twenty years learning to cope with that. Agent readers are newer
and stricter.

## Start with a score

Before you change anything, measure the surface.

```bash
npx -y grapheway@latest audit https://your-site.com
```

The audit checks 14 agent readiness signals, including discovery, the knowledge
graph, `robots.txt` policy, `llms.txt` format, JSON-LD, semantic HTML, SSR
content and MCP. It returns a score out of 100 and the exact gaps.

We ran it across 30 documentation sites that AI assistants read often. The
average was **28/100**. Not one site graded B or better. Most gaps were
structural, not editorial. The content teams had written good material; the
agent surface was missing.

The full reports are public in the
[Agent Readiness Index](https://grapheway.6yte96.me/readiness/).

## Quick start

Run these from your own project. Inside the Grapheway repository, use
`bun run grapheway -- <command>`.

### See a graph in 30 seconds

```bash
npx -y grapheway@latest probe https://expressjs.com --max-pages 3 --no-serve
```

That prints the pages, headings, edges and OpenAPI endpoints it found, then
exits. It is the fastest way to see the graph without running a server.

### Make your site agent-ready

```bash
npx -y grapheway@latest init
```

It detects your framework, writes one config file and mounts the agent surface.
Then score it and publish the badge:

```bash
npx -y grapheway@latest audit https://your-site.com
npx -y grapheway@latest badge --url https://your-site.com --out badge.svg
```

If the site already exists and nobody wants to hand write sections:

```bash
npx -y grapheway@latest init --url https://your-site.com
```

Grapheway reads the live content and drafts the config. You review it and ship
it.

Works with Next.js, Express, Hono, plain Node, Bun, Deno, Cloudflare Workers,
Vercel Edge and static hosts.

### Let a coding agent do it

The [setup guide](https://grapheway.6yte96.me/setup/) has a prompt for Claude
Code, Cursor, Codex or any coding agent. The agent inspects the project, runs
`init`, verifies the endpoints and reports the audit score.

### Use an MCP client without installing

The hosted demo is live:

```text
https://mcp.grapheway.6yte96.me/mcp?url=https://expressjs.com
```

Paste it into Cursor, Claude Desktop, VS Code or any MCP client:

```json
{
  "mcpServers": {
    "grapheway": {
      "url": "https://mcp.grapheway.6yte96.me/mcp?url=https://expressjs.com"
    }
  }
}
```

Change the `url` parameter to any public site. No key, no account.

Or run the same surface locally, with no host and no port:

```bash
npx -y grapheway@latest mcp --probe https://expressjs.com
```

### Read any site without the owner's involvement

```bash
npx -y grapheway@latest probe https://docs.example.com
```

That turns any public site into the same map and serves it locally. Add
`--no-serve --out ./graph` to export it instead. The probe respects
`robots.txt` and stays on the same origin.

---

## What your site exposes

| Route | What an agent gets |
| --- | --- |
| `/.well-known/agent` | Discovery card: protocol, capabilities, endpoints and contact |
| `/graph/v1` | Graph summary |
| `/graph/v1/node` | One typed node, page or section |
| `/graph/v1/edges` | Edges touching a node, with provenance |
| `/graph/v1/search` | Ranked search over the graph |
| `/graph/v1/path` | Shortest path between two nodes, hop by hop |
| `/graph/v1/graph` | The full live graph with version |
| `/graph/v1/events` | Live graph patches over SSE |
| `/graph` | Interactive viewer for people |
| `/agent` | Full manifest |
| `/agent/info` | Site info |
| `/agent/sections` | Curated sections |
| `/agent/actions` | Declared actions |
| `/agent/action` | Run one action over HTTP |
| `/mcp` | Model Context Protocol over streamable HTTP |

Every route sends `Access-Control-Allow-Origin: *`, so any agent can call the
surface cross-origin. You still decide which nodes, edges, pages and actions
exist.

Mount `grapheway/compat` when older clients need the classic files. It serves
`llms.txt`, `agents.txt`, `agents.json`, `robots.txt` and `sitemap.xml` at
runtime, decoupled from the core.

## What you get

- **A live map of your content.** Pages and sections become connected nodes.
  Agents search the map, follow it, and show the path they took.
- **One open door.** `/.well-known/agent` tells any agent what the site offers
  and where to find it.
- **MCP, for free.** Claude Desktop, Cursor, VS Code and other clients use the
  site's map and actions as native tools, with pages as markdown resources.
- **Actions, not just pages.** "Check status", "search", "get a quote": anything
  the site can already do can be offered to agents over HTTP and MCP.
- **Fresh, not stale.** When the site changes, the map can update live instead
  of waiting for the next crawl.
- **Honest snapshots.** A probed map carries its source URL and capture time, so
  an agent can tell the user it read a copy, not the live site.
- **Your rules.** You decide every node, edge, page and action, and you can
  refuse any call.

## How it works

```text
Your website / app
        │  one config
        ▼
┌─────────────────────────────────────┐
│  discovery  /.well-known/agent      │
│  map        /graph/v1               │
│  manifest   /agent                  │
│  tools      /mcp                    │
│  viewer     /graph                  │
└─────────────────────────────────────┘
        ▲                       ▲
   people / search        AI assistants
```

1. Describe your site once.
2. Grapheway serves the map and the tools.
3. Agents read the map instead of scraping, and cite what they used.

## Production controls

The runtime is safe to mount as-is, and the knobs a production site needs are
optional and local to your process:

```ts
import { createGrapheway } from "grapheway/web";

const agent = createGrapheway(config, {
  // Gate every action. Return false, or a status and reason.
  authorize: async (action, args, ctx) => {
    if (action === "delete_page") {
      return { allowed: false, status: 401, reason: "Sign in first" };
    }
    return true;
  },
  // In-process token bucket: 120 requests per minute per client key.
  rateLimit: { windowMs: 60_000, max: 120 },
  // Reject oversized bodies before parsing (Node and Fetch adapters).
  maxBodyBytes: 256 * 1024,
  // Stop runaway actions.
  actionTimeoutMs: 5_000,
  // Refuse work beyond this many concurrent actions.
  maxConcurrentActions: 4,
  // Audit without storing anything.
  onAction: (event) => console.log(event.action, event.status, event.durationMs),
});
```

- Denied actions return 401 or 403. Timeouts return 504. Oversized bodies return
  413. The rate limiter returns 429 with `retry-after`, and the concurrency cap
  returns 503.
- MCP tool failures come back as `isError: true` results, not protocol errors.
- Nothing is logged or stored by default. `onAction` is the hook.

Check any deployment against the protocol:

```bash
npm run conformance -- https://your-site.com
```

## Runs anywhere

The core is framework agnostic and dependency free. `grapheway/web` ships
adapters for `node:http`, Express, Hono and the Web-standard Fetch API, so the
same handler runs on Next.js, Cloudflare Workers, Vercel Edge, Deno and Bun.

Self-host entries are included and tested against the same host contract as the
hosted demo:

- `deploy/vercel`: the hosted Edge demo.
- `deploy/netlify`: a Netlify Functions v2 entry.
- `deploy/node`: a `node:http` server for Node 18+ and Bun.
- `deploy/deno`: a `Deno.serve` entry. A recipe, not the canonical host.

The hosted demo runs at `https://mcp.grapheway.6yte96.me`. The Vercel and
Netlify entries share the same routes, statuses, MCP surface and SSRF guard as
the self-hosted Node and Deno entries.

## Trust and security

- npm package: [grapheway](https://www.npmjs.com/package/grapheway)
- Official MCP Registry: `io.github.6yte96/grapheway`
- Independent listings: [M8ven](https://m8ven.ai/mcp/6yte96/grapheway), [Conduid](https://conduid.com/servers/grapheway), [Glama](https://glama.ai/mcp/servers/6yte96/grapheway)
- Zero runtime dependencies. No API keys. No telemetry.
- MCP tools declare explicit read-only, destructive, idempotent and open-world
  hints.
- Security policy:
  [SECURITY.md](https://github.com/6yte96/grapheway/blob/main/SECURITY.md)
- Static analysis: CodeQL runs in GitHub Actions.

The hosted demo resolves the target over DNS-over-HTTPS, rejects private and
link-local addresses, respects `robots.txt`, caps the crawl, refuses
cross-origin redirects and rate-limits the crawl routes. The runtime is yours to
control, and actions are opt-in. The M8ven listing is a public third-party
assessment, not a vendor claim.

If you find a security issue, report it privately through the security policy.

## Real numbers

Every number here is checkable:

- **0** runtime dependencies (`dependencies` in `packages/grapheway/package.json`)
- **6** subpath exports: `grapheway`, `grapheway/web`, `grapheway/probe`,
  `grapheway/agent`, `grapheway/compat`, `grapheway/cli`
- **366** tests, 6,998 assertions (`bun test`)
- **14** audit signals (`grapheway audit`)
- **30** documentation sites in the public readiness index, average **28/100**,
  none graded B or better

The [live adoption index](https://grapheway.6yte96.me/adopters/) reads a
self-submitted registry and checks each site's public agent card. It never
checks a visitor.

## Who it is for

- **Docs and content teams** who want their site to show up correctly in AI
  answers.
- **SaaS and API companies** who want agents to use their product without a
  custom integration.
- **Agencies** who want a repeatable "make this site agent-ready" service.
- **AI builders** who want a clean way to read public web content without
  building a custom crawler.

## Questions people ask

**What is MCP?**
The Model Context Protocol is a common way for AI assistants to use tools and
read content. Think of it as a standard port that lets Claude, Cursor, VS Code
and other assistants plug into a site.

**What is a knowledge graph?**
A map of the site: pages and sections are the places, links are the roads
between them. Agents search the map and follow a route instead of guessing from
raw HTML.

**Is it free?**
Yes. Apache-2.0. No account, no key, no paid crawler.

**Does the site owner have to install it?**
No. `grapheway probe` works on any public site. The runtime makes the map
permanent and live.

**Is this just `llms.txt`?**
No. `llms.txt` is a static, hand-written file. Grapheway is a live map with
search, provenance, actions and updates. It can serve `llms.txt` as a
compatibility file if older clients still ask for one.

**Does this replace SEO?**
No. SEO helps search engines index and rank pages. Grapheway helps agents
traverse, cite and act on them. The same well-structured content serves both,
but the surface is different.

**Does it collect data?**
No. There is no telemetry. The adoption index is self-submitted and only checks
each site's public agent card.

**What changes for my traffic?**
Agents spend fewer tokens reaching your content because they traverse a map
instead of downloading markup. Answers cite current pages instead of a stale
scrape. Customers land on the right page with the right expectation.

**Is it ready for production?**
It is beta (`v0.4.3`). The core is small, tested and dependency-free. Read the
[technical reference](https://github.com/6yte96/grapheway/blob/main/docs/technical-reference.md)
before a large rollout.

## Learn more

- [Website](https://grapheway.6yte96.me/)
- [Documentation](https://grapheway.6yte96.me/docs/)
- [Writing](https://grapheway.6yte96.me/blog/)
- [Agent setup prompt](https://grapheway.6yte96.me/setup/)
- [Technical reference](https://github.com/6yte96/grapheway/blob/main/docs/technical-reference.md)
- [Protocol spec](https://github.com/6yte96/grapheway/blob/main/docs/spec/README.md)
- [Migration guide](https://github.com/6yte96/grapheway/blob/main/docs/migration.md)
- [White paper](https://github.com/6yte96/grapheway/blob/main/docs/whitepaper.md)
- [Live adoption index](https://grapheway.6yte96.me/adopters/)
- [Agent Readiness Index](https://grapheway.6yte96.me/readiness/)
- [Publishing pack](https://github.com/6yte96/grapheway/tree/main/docs/articles)
- [npm package](https://www.npmjs.com/package/grapheway)
- [Release notes](https://grapheway.6yte96.me/releases/)
- [GitHub releases](https://github.com/6yte96/grapheway/releases)
- [Contributing](https://github.com/6yte96/grapheway/blob/main/CONTRIBUTING.md)
- [Security policy](https://github.com/6yte96/grapheway/blob/main/SECURITY.md)

If this saves you a crawler, [star the repo](https://github.com/6yte96/grapheway).
It helps the next team find it.

---

## License

Apache-2.0. Copyright 2026 byte96. See
[LICENSE](https://github.com/6yte96/grapheway/blob/main/LICENSE),
[NOTICE](https://github.com/6yte96/grapheway/blob/main/NOTICE),
[CLA.md](https://github.com/6yte96/grapheway/blob/main/CLA.md) and
[TRADEMARK.md](https://github.com/6yte96/grapheway/blob/main/TRADEMARK.md).
