# Grapheway Hosted MCP (Netlify)

A thin Netlify Functions v2 entry on [`deploy/demo-core`](../demo-core). Netlify
passes a Web `Request` and a `Context`, so the entry only adds the client IP,
the pinned origin and the optional shared store. Routes, statuses, MCP, SSRF
and budget are the core contract. This is a **recipe**, not a canonical
deployment.

```text
https://<site>.netlify.app/graph?url=https://docs.example.com
POST https://<site>/mcp?url=https://docs.example.com
```

## Routing

`netlify/functions/demo.ts` declares `config = { path: "/*" }`, so one function
serves every path. `context.ip` is copied into `x-netlify-client-ip` when the
platform header is absent, which lets the demo keep one instance per isolate
instead of rebuilding its cache on every request.

## Deploy (founder-only)

```bash
cd deploy/netlify
npx netlify link           # create/link the site; base = deploy/netlify
npx netlify deploy         # draft URL first
npx netlify deploy --prod  # only after the draft answers /health
```

The build needs no secrets. A local build check without an account:

```bash
cd deploy/netlify
bun build netlify/functions/demo.ts --target=browser --outfile=/tmp/grapheway-netlify.js
```

The function imports `../../../demo-core` and `../../../../packages`; Netlify's
esbuild bundler (`node_bundler = "esbuild"` in `netlify.toml`) resolves them
because the repository is checked out in full.

## Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `GRAPHEWAY_DEMO_ORIGIN` | `$URL` or `$DEPLOY_PRIME_URL` | Public origin advertised in discovery and the manifest. **Pin it**; a deploy-preview URL must not leak. |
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
route returns `503`.

## Limits and wording

- Netlify Functions have a synchronous execution limit documented as 60 s, and
  the plan has a monthly invocation/run-time allowance. The core's 15 s crawl
  deadline is the real bound.
- No private-egress backstop; the entry supplies a DoH `resolveHost`. DNS
  rebinding remains possible (ADR-003 §7).
- The 30 requests/minute bucket is per client **per instance** with the memory
  store, and host-wide with Upstash Redis.

## Kill switch

Set `GRAPHEWAY_DEMO_DISABLED=1`, redeploy, or lock the previous deploy in the
Netlify dashboard. Expected: `503` with `retry-after: 3600` on `/health` and
every other route.

## Status

Recipe added 2026-12-04. Not deployed. Last built: local `bun build` only. No
account, token or DNS change was made.
