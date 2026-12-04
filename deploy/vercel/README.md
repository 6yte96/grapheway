# Grapheway Hosted MCP (Vercel)

A thin Vercel Edge entry on [`deploy/demo-core`](../demo-core). It serves the
same routes, status codes, MCP surface, SSRF guard and budget as the Cloudflare
Worker. This is a **recipe**, not a canonical deployment.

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

## Deploy (founder-only)

```bash
cd deploy/vercel
npx vercel link            # create/link the project; root = deploy/vercel
npx vercel deploy          # preview first
npx vercel deploy --prod   # only after the preview answers /health
```

The build needs no secrets and no install: the function imports the repo's
TypeScript directly. Vercel can read files outside the project root by default,
so `../../demo-core` and `../../packages` are available. A local build check
without an account:

```bash
cd deploy/vercel
bun build api/index.ts --target=browser --outfile=/tmp/grapheway-vercel.js
```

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

- **Vercel Hobby is non-commercial (ToS §4)** and the URL can disappear. The
  canonical URL stays on the Cloudflare custom domain.
- Edge code size: 1 MB Hobby. One region by default; cold starts are accepted.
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

Recipe added 2026-12-04. Not deployed. Last built: local `bun build` only. No
account, token or DNS change was made.
