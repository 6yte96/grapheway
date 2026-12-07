# Grapheway Hosted MCP (Deno)

A thin Deno entry on [`deploy/demo-core`](../demo-core). `Deno.serve` passes a
Web `Request` and the connection info, so the entry only adds the client IP,
the pinned origin and the optional shared store. Routes, statuses, MCP, SSRF
and budget are the core contract. This is a **recipe**, not a canonical
deployment.

```text
https://<app>.deno.net/graph?url=https://docs.example.com
POST https://<app>/mcp?url=https://docs.example.com
```

## Status and the Deno Deploy shutdown

Added 2026-12-07 for the 0.4.2 batch. Not deployed; the live smoke needs the
founder's Deno account.

**Deno Deploy shuts down around April 2027** (Deno announced the Cloudflare
move on 2026-10-09). The entry stays useful as a **self-hosted Deno** recipe
and as the host-contract proof that `deploy/demo-core` is platform-neutral. It
is not the canonical demo host.

## Deploy

Deno Deploy's GitHub app does not support a repository subdirectory, so the
dashboard integration cannot point at `deploy/deno` directly. Use one of:

```bash
# CLI deploy from the subdirectory (see `deno deploy --help` for the current
# app flags; the CLI is the supported path for monorepos).
cd deploy/deno
deno deploy

# Or copy this directory into a standalone repository and connect that.
```

The entry needs no build step and no secrets. A local run:

```bash
cd deploy/deno
GRAPHEWAY_DEMO_ORIGIN=http://localhost:8000 deno task start
curl -s http://localhost:8000/health
```

For the self-host permission model, `deno task start` grants `--allow-net` and
`--allow-env` only.

## Entry contract

`main.ts` reads `Deno.env` and calls `Deno.serve(handler)`. `handler.ts` owns
the request rebuild: it deletes any client-supplied `x-deno-remote-addr`,
copies `info.remoteAddr.hostname` when present, and calls the core. The adapter
reads `x-forwarded-for` first (Deno Deploy sets it) and the socket fallback
second; one `unknown` bucket is shared when neither exists.

The adapter **prefers `x-forwarded-for`** because Deno Deploy sets it. A
self-host must run behind a reverse proxy that overwrites the header, or the
client can choose its own rate bucket. With no forwarded header the socket
address is the fallback.

## Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `GRAPHEWAY_DEMO_ORIGIN` | `https://demo.invalid` | Public origin advertised in discovery and the manifest. **Pin it**; Deno Deploy exposes no documented public-origin variable. |
| `GRAPHEWAY_DEMO_DAILY_CRAWLS` | `300` | Crawls per UTC day, host-wide with a shared store. |
| `GRAPHEWAY_DEMO_DAILY_PAGES` | `2400` | Pages per UTC day. |
| `GRAPHEWAY_DEMO_ISOLATE_CRAWLS` | `20` | Per-instance backstop; skipped when a shared store is selected. |
| `GRAPHEWAY_DEMO_DISABLED` | unset | Kill switch: `1`, `true`, `yes` or `on` returns `503` with `retry-after` on every route. |
| `GRAPHEWAY_DEMO_STORE` | unset | `upstash` or `kv` selects a shared store; unset/`memory` is the bounded in-process store. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | unset | Upstash REST credentials (host secret). |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | unset | Legacy Vercel KV-compatible names (host secret), still accepted. |
| `GRAPHEWAY_DEMO_RESOLVE` | `doh` | `off` disables the DoH resolver only when the project has its own network boundary. |
| `GRAPHEWAY_DEMO_DOH` | `https://cloudflare-dns.com/dns-query` | DNS-over-HTTPS endpoint for `resolveHost`. |

A selected store with a missing URL/token fails closed: the first expensive
route returns `503`.

## Limits and wording

- Deno Deploy's plan limits change; this recipe promises no tier. The core's
  15 s crawl deadline and 8-page budget are the real bound.
- No private-egress backstop; the entry supplies a DoH `resolveHost`. DNS
  rebinding remains possible (ADR-003 §7).
- The 30 requests/minute bucket is per client **per instance** with the memory
  store, and host-wide with Upstash Redis.
- Deno KV is not implemented as a store. Use Upstash for host-wide counters.

## Kill switch

Set `GRAPHEWAY_DEMO_DISABLED=1` and redeploy, or remove the app in the Deno
dashboard. Expected: `503` with `retry-after: 3600` on `/health` and every
other route.

## Verify (live smoke, founder)

```bash
BASE=https://<app>.deno.net
curl -s "$BASE/health"                       # released version
curl -s "$BASE/.well-known/agent" | jq -r .url
curl -s -X POST "$BASE/mcp?url=https://example.com" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}'
curl -s -o /dev/null -w '%{http_code}\n' "$BASE/graph/v1/graph?url=http://169.254.169.254/"
```

Expected: `/health` 200 at the released version; the discovery URL is the
pinned origin; MCP `initialize` 200; SSRF 400.
