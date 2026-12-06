# Hosting the demo

One core, one adapter, thin labelled entries. The demo core is
[`demo-core`](./demo-core); each directory here is an entry or a recipe.

| Entry | Tier | Deploy | State |
| --- | --- | --- | --- |
| [`cloudflare-worker`](./cloudflare-worker) | supported, canonical | team, founder-approved | per-isolate memory or KV |
| `node` / `bun` | supported (0.6.0) | native runtime | memory or shared |
| [`vercel`](./vercel) | recipe | founder-only | memory or Upstash (shared) |
| [`netlify`](./netlify) | recipe | founder-only | memory or Upstash (shared) |
| Deno | recipe (0.6.0) | founder-only | Deno KV or shared |
| Lambda, Fly.io, Cloud Run | community | not ours | none promised |

A recipe is in the repo and builds without secrets. It is not a canonical
deployment and has no uptime promise. A break is P3, and the recipe is dropped
after two releases of drift.

## The canonical URL

**`mcp.grapheway.6yte96.me` is the one canonical URL we control.** The
Cloudflare Worker custom domain needs the `6yte96.me` zone on Cloudflare (or a
route); DNS and zone access are founder-only.

Rules:

1. `workers.dev` stays an alias until the custom domain answers `/health` at the
   released version.
2. Do not repoint the MCP registry, docs or the README until that check passes.
3. Vercel and Netlify are mirrors for a recipe. They are never the registry
   remote and never the URL people put in client config.
4. A host move is a DNS change, not a registry republish.
5. The canonical URL never points at a host we cannot turn off. Every entry has
   the `GRAPHEWAY_DEMO_DISABLED` kill switch.

Nothing in this directory was deployed by the 0.4.1 batch. The founder's
accounts, tokens and DNS are required for each live step.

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
| `GRAPHEWAY_DEMO_ORIGIN` | Pinned public origin. Required for a real deployment. |
| `GRAPHEWAY_DEMO_DAILY_CRAWLS`, `GRAPHEWAY_DEMO_DAILY_PAGES`, `GRAPHEWAY_DEMO_ISOLATE_CRAWLS` | Budget overrides. |
| `GRAPHEWAY_DEMO_DISABLED` | Kill switch. |
| `GRAPHEWAY_DEMO_STORE` | `upstash`, `kv` or `memory` (default). |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST credentials (the integration names). |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Legacy Vercel KV-compatible names, still accepted. Vercel KV was sunset into Upstash Redis in December 2024. |
| `GRAPHEWAY_DEMO_RESOLVE` | `doh` (default) or `off`. |
| `GRAPHEWAY_DEMO_DOH` | DoH endpoint. |

No secret is ever committed. The token is read by the entry at setup and never
logged, echoed in an error, or put in a response.
