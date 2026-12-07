# Grapheway Hosted MCP (Vercel)

The live hosted demo: **https://mcp.grapheway.6yte96.me**. A thin Vercel Edge
entry on [`deploy/demo-core`](../demo-core). It serves the same routes, status
codes, MCP surface, SSRF guard and budget as the Cloudflare Worker entry. The
entry is also a recipe for self-hosting on your own Vercel account.

```text
https://<project>.vercel.app/graph?url=https://docs.example.com
POST https://<project>/mcp?url=https://docs.example.com
```

## Why a rewrite

Vercel serves a function in `api/index.ts` at `/api`, not at `/`. `vercel.json`
rewrites every public path to `/api` and carries the original path in
`__gw_path`; the entry removes that marker and restores the pathname before the
core routes it. A POST body is preserved.

The rewrite is one line:

```json
{ "source": "/(.*)", "destination": "/api?__gw_path=/$1" }
```

The first live deploy must prove that `?url=` survives the rewrite. That is a
founder deploy check, not something CI can verify without an account.

## Why the handler is prebuilt

Vercel uploads only this directory (`deploy/vercel`), so its edge builder cannot
resolve `../demo-core` or `../../packages`. `api/index.js` is the static entry
Vercel reads; it must contain the literal `export const config = { runtime:
"edge" }`. `api/handler.js` is the bundled output of `entry.ts` and is
committed. Rebuild it after any core change:

```bash
cd deploy/vercel
bun run build:edge
bun run check:edge   # non-zero if api/handler.js is stale
```

The bundle is about 234 KB, under the 1 MB Hobby edge limit.

## Deploy (founder-only)

```bash
cd deploy/vercel
bun run build:edge
npx vercel link            # project root = deploy/vercel
npx vercel deploy          # preview first
npx vercel deploy --prod   # only after the preview answers /health
```

The project is deliberately **not** linked to GitHub. A push to `main` must not
ship an unreleased demo; deploy from a checked-out release commit. Pin
`GRAPHEWAY_DEMO_ORIGIN` to the public host in the production environment.

## Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `GRAPHEWAY_DEMO_ORIGIN` | `https://$VERCEL_PROJECT_PRODUCTION_URL` or `https://$VERCEL_URL` | Public origin advertised in discovery and the manifest. **Pin it**; a preview URL must not leak. |
| `GRAPHEWAY_DEMO_DAILY_CRAWLS` | `300` | Crawls per UTC day, host-wide with a shared store. |
| `GRAPHEWAY_DEMO_DAILY_PAGES` | `2400` | Pages per UTC day. |
| `GRAPHEWAY_DEMO_ISOLATE_CRAWLS` | `20` | Per-instance backstop; skipped when a shared store is selected. |
| `GRAPHEWAY_DEMO_DISABLED` | unset | Kill switch: `1`, `true`, `yes` or `on` returns `503` with `retry-after` on every route. |
| `GRAPHEWAY_DEMO_STORE` | unset | `upstash` or `kv` selects a shared store; unset/`memory` is the bounded in-process store. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | unset | Upstash REST credentials (host secret). |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | unset | Legacy Vercel KV-compatible names (host secret), still accepted. Vercel KV became Upstash Redis in December 2024. |
| `GRAPHEWAY_DEMO_RESOLVE` | `doh` | `off` disables the DoH resolver only when the project has its own network boundary. |
| `GRAPHEWAY_DEMO_DOH` | `https://cloudflare-dns.com/dns-query` | DNS-over-HTTPS endpoint for `resolveHost`. |

A selected store with a missing URL/token fails closed: the first expensive
route returns `503`, it never falls back to memory.

## Limits and wording

- **Vercel Hobby is non-commercial (ToS §4)** and the URL can disappear.
  `mcp.grapheway.6yte96.me` is canonical and the `vercel.app` host is an alias;
  a paid plan is a founder decision.
- Edge code size: 1 MB Hobby. Edge executes in the request region; cold starts
  are accepted.
- Edge must start responding within 25 s; the core's whole-crawl deadline is
  15 s, so a slow site is a `503`, not a partial graph.
- There is no private-egress backstop like Cloudflare's. The entry supplies a
  DoH `resolveHost`; DNS rebinding remains possible (ADR-003 §7). Do not call
  this host hardened against a private network.
- The 30 requests/minute bucket is per client **per instance** with the memory
  store, and host-wide with Upstash Redis. The docs must say which is deployed.

## Kill switch

Set `GRAPHEWAY_DEMO_DISABLED=1` in the project environment and redeploy, or roll
back the previous deployment in the Vercel dashboard. Expected: `503` with
`retry-after: 3600` on `/health` and every other route.

## Status

Live since 2026-12-06 at `https://mcp.grapheway.6yte96.me` (custom domain,
valid certificate; `grapheway-mcp.vercel.app` is an alias): Edge runtime,
version 0.4.2, pinned origin, in-process memory store. Verified live:
custom-domain HTTPS (5/5), `/health`, `?url=` through the rewrite on GET and
MCP POST, `/graph`, `/graph/v1/graph?url=https://expressjs.com` (233 nodes,
611 edges, 6.1 s), MCP `initialize` / `tools/list` / `tools/call`,
`OPTIONS /mcp`, the 404 body, and the SSRF rejects (`169.254.169.254`,
`localhost`, `file:`). The Cloudflare Worker was deleted the same day.

Not verified live: the kill switch (`GRAPHEWAY_DEMO_DISABLED=1`) and a shared
Upstash store. Both are covered by the demo-core tests.
