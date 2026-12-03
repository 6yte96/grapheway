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
data, never a live agent). Crawled page bodies are cached beside it under the
same TTL so `get_page`/resources answer from the crawl; a shared store must not
persist those values.

Budget defaults: 300 crawls/day, 2,400 pages/day, 20 crawls per isolate per day,
8 pages per crawl, depth 2, 3 concurrent fetches, 8 s per fetch, 15 s deadline,
60 s negative cache, 40 snapshots, 30 requests/minute per client. Every counter
is per isolate on Cloudflare Free; this is not a global budget.

A store throw, an exhausted budget, a missed deadline or the kill switch returns
`503` with `retry-after`. A target that fetched no page returns a named `502`.
