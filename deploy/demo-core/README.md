# Hosted demo core

One implementation of the hosted grapheway demo, behind one adapter. The
Cloudflare Worker in `../cloudflare-worker` is a thin entry; the next host
(Vercel, Netlify, Deno, Node/Bun) is another thin entry on the same core.

```ts
import { createHostedDemo, type DemoAdapter } from "./deploy/demo-core/src/index.ts";

const demo = createHostedDemo({
  name: "my-host",
  clientIp: (request) => request.headers.get("x-real-ip") ?? "unknown",
  origin: "https://demo.example.com",
});

export default { fetch: (request: Request) => demo.fetch(request) };
```

## The contract

`createHostedDemo(adapter)` returns `{ fetch(Request): Promise<Response> }`.

| Capability | Required | Method / value |
| --- | --- | --- |
| `name` | yes | string label |
| `clientIp` | yes | `(request) => string` |
| `origin` | yes | public origin string, pinned by the host |
| `clock` | no | `() => number` (epoch ms); default `Date.now` |
| `store` | no | `get`, `set`, `delete`, `incr`; default bounded in-process map |
| `waitUntil` | no | `(promise) => void` (accepted; no background work in 0.4.0) |
| `resolveHost` | no | `(hostname) => Promise<string[]>` for the SSRF guard |
| `budget` | no | overrides for the ADR-003 limits |
| `disabled` | no | kill switch; every route returns `503` |

The core reads no environment, bindings, process or host global. Only the entry
does, at setup. One capability, one method; no host conditionals.

## State

The cache holds a serializable snapshot `{graph, config, expiresAt}` (plain
data, never a live agent). Crawled page bodies are **instance-local**: they live
in a bounded in-process map so `get_page`/resources answer from the crawl, and a
shared KV/Upstash store never receives raw HTML.

A `DemoStore` may declare `shared: true` (the Upstash/KV adapter does). The
daily budget then bounds the whole host and the per-isolate crawl cap is
skipped; the default in-process store keeps both caps per instance. The rate
bucket and the snapshot cache are shared in the same way.

Budget defaults: 300 crawls/day, 2,400 pages/day, 20 crawls per isolate per day
(only with an in-process store), 8 pages per crawl, depth 2, 3 concurrent
fetches, 8 s per fetch, 15 s deadline, 60 s negative cache, 40 snapshots, 30
requests/minute per client. On Cloudflare Free every counter is per isolate;
this is not a global budget. With a shared store the daily and rate limits are
host-wide, and the docs must say which one a deployment uses.

A store throw, an exhausted budget, a missed deadline or the kill switch returns
`503` with `retry-after`. A target that fetched no page returns a named `502`.

## Routes

| Route                                | Purpose |
| ------------------------------------ | ------- |
| `GET /graph?url=<site>`              | Human viewer: self-contained HTML, one cached snapshot |
| `GET /graph/v1?url=<site>`           | Graph summary (existing 0.3.2 shape) |
| `GET /graph/v1/graph?url=<site>`     | Full graph dump for the viewer |
| `GET /graph/v1/node?url=<site>&id=`  | Node detail |
| `GET /graph/v1/edges?url=<site>&id=` | Edges touching a node |
| `GET /graph/v1/search?url=<site>&q=` | Ranked node search |
| `GET /graph/v1/path?url=<site>&from=&to=` | Shortest path |
| `GET /agent/info?url=<site>`         | Site info for the viewer drawer |
| `POST /mcp?url=<site>`               | MCP surface |

Every route uses the same target contract: `?url=`, the SSRF check before any
fetch, the per-client rate limit, the 8-page/15 s crawl budget and the
10-minute snapshot cache. A cached target does not crawl again, so opening or
refreshing the viewer costs no page fetches.

The viewer is the existing `packages/grapheway/src/web/viewer.ts` page with a
small injected config (`api`, `target`, `mcp`, `events`). It stays a plain
HTML/CSS/JS string: no `node:` import, no `process`, no `cf-` header and no
module-level state, so the same core serves it on any host. Realtime SSE is
disabled for the hosted snapshot (`events: false`); the page shows `SNAPSHOT`
instead of reconnecting.
