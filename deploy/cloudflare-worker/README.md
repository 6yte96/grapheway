# Grapheway Hosted MCP (Cloudflare Worker)

> **Retired as the project's hosted demo on 2026-12-06.** The live demo moved
> to Vercel at `https://grapheway-mcp.vercel.app`, and the project's Worker was
> deleted. This recipe still deploys under your own Cloudflare account.

A zero-install remote MCP endpoint:

```
POST https://grapheway-mcp.<account>.workers.dev/mcp?url=https://docs.example.com
```

The Worker probes the target site (same-origin, robots-aware, 8 pages), builds
its knowledge graph, and serves the full grapheway MCP surface: `graph_node`,
`graph_neighbors`, `graph_search`, `graph_path`, the site's actions, and pages
as markdown resources.

The Worker is a thin entry. All behaviour lives in
[`deploy/demo-core`](../demo-core), behind one five-capability adapter, so the
same demo can run on another host without changing a route, status or header.

## Deploy

```bash
cd deploy/cloudflare-worker
wrangler deploy
```

Requires a Cloudflare account and `wrangler login`. The demo runs on the Free
plan. It shares that plan's 100,000 requests/day account quota with every other
Worker on the account, so the budget below is a safety control, not decoration.

### Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `GRAPHEWAY_DEMO_ORIGIN` | `https://grapheway-mcp.usmani3923.workers.dev` | Public URL advertised in discovery, the manifest and the MCP endpoint. Pinned; a preview host must not leak. |
| `GRAPHEWAY_DEMO_DAILY_CRAWLS` | `300` | Crawls started per UTC day, per isolate. |
| `GRAPHEWAY_DEMO_DAILY_PAGES` | `2400` | Pages fetched per UTC day, per isolate. |
| `GRAPHEWAY_DEMO_ISOLATE_CRAWLS` | `20` | Hard crawl cap for one isolate per UTC day. |
| `GRAPHEWAY_DEMO_DISABLED` | unset | Kill switch. `1`, `true`, `yes` or `on` returns `503` with `retry-after` on every route. |

There is no shared counter on Free, so every counter above is per isolate. The
numbers bound one isolate; they are not a global budget. A true global budget
needs a shared store (0.4.1 and later).

## Budget and failure rules

- 8 pages per crawl, depth 2, 3 concurrent fetches, 8 s per fetch, 15 s for the
  whole crawl.
- One crawl per target at a time; ten concurrent requests make one crawl.
- Successful snapshots are cached for 10 minutes, at most 40 per isolate.
- A failed target is cached for 60 s, so a dead site is not retried on every
  request.
- The daily crawl and page budgets, and the per-isolate cap, return `503` with
  `retry-after` before the next fetch.
- A crawl past the 15 s deadline returns `503`, not a partial graph.
- If the state store throws, the request returns `503`; the demo refuses rather
  than crawling uncounted.
- The demo's own `30 requests/minute per client` guard is unchanged. On a host
  that cannot supply a client IP, every caller shares one bucket.

## Kill switch (founder-only)

Disable the demo without touching DNS, the registry or the rest of the account:

```bash
cd deploy/cloudflare-worker
npx wrangler deploy --var GRAPHEWAY_DEMO_DISABLED:1
```

Expected result, immediately:

```bash
curl -i https://grapheway-mcp.usmani3923.workers.dev/health
# HTTP/2 503
# retry-after: 3600
# {"error":"The hosted demo is temporarily disabled"}
```

Every route, including `/health` and `OPTIONS`, answers `503` with `retry-after`
while the flag is set. The two production sites on the same account are
untouched. Restore with `npx wrangler deploy` (no var), or roll back to the
pinned previous deployment with `npx wrangler rollback` (founder-only).

The same switch is proved without a deploy in
`packages/grapheway/test/worker/entry.test.ts` with a fake environment.

## What to watch on the shared Free plan

- **Account requests/day** in the Cloudflare dashboard (Workers & Pages →
  account metrics, or the account quota panel). The ceiling is 100,000/day
  across every Worker.
- **Error 1027** (account request limit exceeded). If it appears, the demo has
  already affected the other sites; pull the kill switch now.
- **Worker CPU time** and the demo's request count, which should be a small
  fraction of the account total.

Recommended threshold: pull the switch when the account reaches about 50% of
the daily quota (50,000 requests) or on the first 1027. Investigate before
restoring.

## Client config

Cursor / Claude Desktop / VS Code (streamable HTTP):

```json
{
  "mcpServers": {
    "grapheway-express": {
      "url": "https://grapheway-mcp.<account>.workers.dev/mcp?url=https://expressjs.com"
    }
  }
}
```

Each site gets its own URL — one Worker, any website.

## Guardrails

- Public `http(s)` URLs only; localhost, private ranges and metadata hosts are rejected.
- Same-origin crawl only, `robots.txt` respected.
- No accounts, no cookies, no visitor tracking.

This is a demo/distribution surface. For production, run `grapheway gateway`
under your own control or mount `grapheway/web` into your site.
