/**
 * Vercel host mapping for the demo core.
 *
 * This is the only Vercel-aware file: the forwarded IP header, the deployment
 * environment and the optional Upstash/KV store. It has no routes, statuses or
 * crawl rules.
 *
 * Vercel has no private-egress backstop like Cloudflare, so a DoH resolver is
 * the default `resolveHost`. Set `GRAPHEWAY_DEMO_RESOLVE=off` only when the
 * project has its own network boundary.
 */

import type { DemoAdapter, DemoStore } from "../../demo-core/src/index.ts";
import { createDohResolver } from "../../shared/dns.ts";
import {
  absoluteOrigin,
  clientIpFrom,
  demoBudgetFromEnv,
  truthy,
  type EnvMap,
} from "../../shared/env.ts";
import { storeFromEnv } from "../../shared/upstash.ts";

export type VercelEnv = EnvMap;

export interface VercelOptions {
  /** Injectable fetch for the store and the resolver in tests. */
  fetch?: typeof fetch;
  /** Per-request `context.waitUntil`; no background work ships in 0.5.0. */
  waitUntil?: (promise: Promise<unknown>) => void;
  /** Injectable resolver for tests; overrides the DoH default. */
  resolveHost?: (hostname: string) => Promise<string[]>;
}

/** Fallback origin; a deployment should always pin `GRAPHEWAY_DEMO_ORIGIN`. */
const FALLBACK_ORIGIN = "https://demo.invalid";

/** Vercel's client IP headers, most specific first. */
export const VERCEL_IP_HEADERS = ["x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip"] as const;

export function vercelAdapter(env: VercelEnv = {}, options: VercelOptions = {}): DemoAdapter {
  const origin =
    absoluteOrigin(env.GRAPHEWAY_DEMO_ORIGIN) ??
    absoluteOrigin(env.VERCEL_PROJECT_PRODUCTION_URL) ??
    absoluteOrigin(env.VERCEL_URL) ??
    FALLBACK_ORIGIN;

  const store: DemoStore | undefined = storeFromEnv(env, options.fetch);

  const resolverMode = (env.GRAPHEWAY_DEMO_RESOLVE ?? "doh").trim().toLowerCase();
  const resolveHost =
    options.resolveHost ??
    (resolverMode === "off"
      ? undefined
      : createDohResolver({
          endpoint: env.GRAPHEWAY_DEMO_DOH,
          fetch: options.fetch,
        }));

  return {
    name: "vercel",
    origin,
    clientIp: (request) => clientIpFrom(request, VERCEL_IP_HEADERS),
    clock: () => Date.now(),
    store,
    waitUntil: options.waitUntil,
    resolveHost,
    budget: demoBudgetFromEnv(env),
    disabled: truthy(env.GRAPHEWAY_DEMO_DISABLED),
  };
}
