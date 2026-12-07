# Grapheway Hosted MCP (Node / Bun)

A self-hosted Node or Bun server on [`deploy/demo-core`](../demo-core). The
server turns a Node request into a Web `Request`, the core answers it, and the
Web `Response` streams back. Routes, statuses, MCP, SSRF and budget are the
core contract; this directory only adds the runtime, the identity and the
environment.

```text
https://<host>/graph?url=https://docs.example.com
POST https://<host>/mcp?url=https://docs.example.com
```

Supported self-host entry, added in 0.4.2. It is not the canonical demo host.

## Why `main.js` is committed

`entry.ts`, `server.ts` and `handler.ts` are the readable source. Node cannot
resolve this repo's `.js`-to-`.ts` package imports or the tsconfig `paths` map,
so the entry ships as a bundle (the same reason the Deno entry does):

```bash
cd deploy/node
bun run build:node   # entry.ts -> main.js, about 234 KB, node: builtins external
bun run check:node   # non-zero when main.js is stale
```

`node main.js` needs Node 18 or newer (global `fetch`, `Request`, `Response`)
and no `node_modules`. `bun main.js` works too. Rebuild the bundle after any
`demo-core` or package change; `check:node` fails on a stale copy.

## Run

```bash
cd deploy/node
GRAPHEWAY_DEMO_ORIGIN=http://localhost:3000 PORT=3000 node main.js
```

A deployment pins `GRAPHEWAY_DEMO_ORIGIN` to the public URL and sits behind a
TLS reverse proxy (Caddy, nginx, a container ingress). The process is one
long-lived instance; run several behind a proxy only with a shared store, or
each will have its own budget and cache.

## Identity and the proxy rule

The server deletes any client-supplied `x-grapheway-node-addr` and writes the
socket address there. That is the rate identity by default.

`x-forwarded-for` is read **only** when `GRAPHEWAY_DEMO_TRUST_PROXY=1` (or the
server is built with `trustProxy: true`). Set it only behind a proxy that
overwrites the header on every request. A direct self-host that trusts the
header lets a client choose its own 30/minute bucket.

## Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Listener port and the fallback origin. |
| `GRAPHEWAY_DEMO_ORIGIN` | `http://localhost:<PORT>` | Public origin advertised in discovery and the manifest. **Pin it** in a deployment. |
| `GRAPHEWAY_DEMO_TRUST_PROXY` | unset | `1`, `true`, `yes` or `on` reads `x-forwarded-for`. Only behind an overwriting proxy. |
| `GRAPHEWAY_DEMO_DAILY_CRAWLS` | `300` | Crawls per UTC day, host-wide with a shared store. |
| `GRAPHEWAY_DEMO_DAILY_PAGES` | `2400` | Pages per UTC day. |
| `GRAPHEWAY_DEMO_ISOLATE_CRAWLS` | `20` | Per-process backstop; skipped when a shared store is selected. |
| `GRAPHEWAY_DEMO_DISABLED` | unset | Kill switch: `1`, `true`, `yes` or `on` returns `503` with `retry-after` on every route. |
| `GRAPHEWAY_DEMO_STORE` | unset | `upstash` or `kv` selects a shared store; unset/`memory` is the bounded in-process store. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | unset | Upstash REST credentials (host secret). |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | unset | Legacy Vercel KV-compatible names (host secret), still accepted. |
| `GRAPHEWAY_DEMO_RESOLVE` | `doh` | `off` disables the DoH resolver only when the process has its own network boundary. |
| `GRAPHEWAY_DEMO_DOH` | `https://cloudflare-dns.com/dns-query` | DNS-over-HTTPS endpoint for `resolveHost`. |

A selected store with a missing URL or token fails closed: the first expensive
route returns `503`.

## Limits and wording

- The core's 15 s crawl deadline and 8-page budget are the real bound; this
  process adds no platform quota.
- No private-egress backstop; the entry supplies a DoH `resolveHost`. DNS
  rebinding remains possible (ADR-003 §7).
- The 30 requests/minute bucket is per client per process with the memory
  store, and host-wide with Upstash Redis.
- The process must stay reachable: a restart clears the in-process cache and
  the per-process counters. Use Upstash for host-wide limits.
- `node:http` is deliberately boring. Terminate TLS and HTTP/2 at the proxy.

## Kill switch

Set `GRAPHEWAY_DEMO_DISABLED=1` and restart the process. Expected: `503` with
`retry-after: 3600` on `/health` and every other route.

## Verify (local, no account)

```bash
BASE=http://localhost:3000
curl -s "$BASE/health"                       # 200, released version
curl -s "$BASE/.well-known/agent" | jq -r .url
curl -s -X POST "$BASE/mcp?url=https://example.com" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}'
curl -s -o /dev/null -w '%{http_code}\n' "$BASE/graph/v1/graph?url=http://169.254.169.254/"
```

Expected: `/health` 200 at the released version; the discovery URL is the
pinned origin; MCP `initialize` 200; SSRF 400.
