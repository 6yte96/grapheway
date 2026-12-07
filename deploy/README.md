# Hosting the demo

One core, one adapter, thin labelled entries. The demo core is
[`demo-core`](./demo-core); each directory here is an entry or a recipe.

| Entry | Tier | Deploy | State |
| --- | --- | --- | --- |
| [`vercel`](./vercel) | supported, live demo host | founder-only | memory (per instance) or Upstash (shared) |
| [`cloudflare-worker`](./cloudflare-worker) | supported (self-host) | your account | per-isolate memory or KV |
| [`node`](./node) | supported (self-host, 0.4.2) | your runtime | memory or Upstash (shared) |
| [`netlify`](./netlify) | recipe | founder-only | memory or Upstash (shared) |
| [`deno`](./deno) | recipe (0.4.2) | founder-only | memory or Upstash (shared) |
| Lambda, Fly.io, Cloud Run | community | not ours | none promised |

A recipe is in the repo and builds without secrets. It is not a canonical
deployment and has no uptime promise. A break is P3, and the recipe is dropped
after two releases of drift.

## The hosted demo

The project's hosted demo is **https://mcp.grapheway.6yte96.me**, the Vercel
Edge entry in [`vercel`](./vercel). The Cloudflare Worker at
`grapheway-mcp.usmani3923.workers.dev` was retired on 2026-12-06 and the Worker
was deleted. `server.json`, the README and the docs point at the Vercel host.

`mcp.grapheway.6yte96.me` is the canonical host, live since 2026-12-06. The
`grapheway-mcp.vercel.app` URL is an alias. The domain is attached to the
Vercel project and serves the 0.4.1 demo with a valid certificate.

Rules:

1. Pin `GRAPHEWAY_DEMO_ORIGIN` to the URL users see. A preview URL must not leak.
2. The live demo uses the in-process memory store, so the 300-crawl/2,400-page
   daily budget and the 30/minute bucket are per instance. Move to Upstash
   before claiming host-wide limits.
3. Vercel Hobby is non-commercial (ToS §4) and the URL can disappear. A custom
   domain or a paid plan is the durable fix.
4. A host move is a DNS change, not a registry republish. Republish the registry
   only after `/health` answers at the released version.
5. The canonical URL never points at a host we cannot turn off. Every entry has
   the `GRAPHEWAY_DEMO_DISABLED` kill switch.

The Vercel demo was deployed on 2026-12-06 with the founder's Vercel account.
The custom domain is live; a paid plan and the MCP registry republish still
need the founder.

## Shared state, honestly

| Store | Scope | Consistency | Daily budget | 30/min rate |
| --- | --- | --- | --- | --- |
| default in-process | one instance | exact | per instance | per client per instance |
| Upstash Redis (Vercel Marketplace) | all instances | exact, atomic | host-wide | per client, host-wide |
| Cloudflare KV (not used in 0.4.1) | all isolates | eventually consistent | host-wide (eventual) | approximate |

The core's `DemoStore.shared` flag is what changes the wording: with a shared
store the 300 crawls/day and 2,400 pages/day bound the host and the 20-crawl
per-isolate cap is skipped; without one, every number is per instance and the
docs must say "per instance". The budget is still a hard stop: a refused crawl
is `503` with `retry-after`, and a store error counts as exhausted.

The Upstash store keeps snapshots, negative-cache entries, rate buckets and budget
counters. Crawled page bodies stay instance-local and never go into a shared
value.

## Environment

The entries share these names:

| Variable | Meaning |
| --- | --- |
| `PORT` | Node/Bun listener port; the fallback origin is `http://localhost:<PORT>`. |
| `GRAPHEWAY_DEMO_ORIGIN` | Pinned public origin. Required for a real deployment. |
| `GRAPHEWAY_DEMO_TRUST_PROXY` | Node/Bun only: read `x-forwarded-for`. Set it only behind an overwriting proxy. |
| `GRAPHEWAY_DEMO_DAILY_CRAWLS`, `GRAPHEWAY_DEMO_DAILY_PAGES`, `GRAPHEWAY_DEMO_ISOLATE_CRAWLS` | Budget overrides. |
| `GRAPHEWAY_DEMO_DISABLED` | Kill switch. |
| `GRAPHEWAY_DEMO_STORE` | `upstash`, `kv` or `memory` (default). |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST credentials (the integration names). |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Legacy Vercel KV-compatible names, still accepted. Vercel KV was sunset into Upstash Redis in December 2024. |
| `GRAPHEWAY_DEMO_RESOLVE` | `doh` (default) or `off`. |
| `GRAPHEWAY_DEMO_DOH` | DoH endpoint. |

No secret is ever committed. The token is read by the entry at setup and never
logged, echoed in an error, or put in a response.
