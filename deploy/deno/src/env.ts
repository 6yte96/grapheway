/**
 * Deno host mapping for the demo core.
 *
 * This is the only Deno-aware file: the platform client IP, the deployment
 * environment and the optional Upstash store. It has no routes, statuses or
 * crawl rules.
 *
 * Deno Deploy sets `x-forwarded-for`; a direct self-hosted Deno server has no
 * proxy and the entry passes `remoteAddr` as `x-deno-remote-addr`. The adapter
 * prefers the platform header and falls back to the socket, so a self-host
 * must sit behind a proxy that overwrites the forwarded header (the recipe
 * says so).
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

export type DenoEnv = EnvMap;

export interface DenoOptions {
  /** Injectable fetch for the store and the resolver in tests. */
  fetch?: typeof fetch;
  /** Static background hook; Deno Deploy has no per-request `waitUntil`. */
  waitUntil?: (promise: Promise<unknown>) => void;
  /** Injectable resolver for tests; overrides the DoH default. */
  resolveHost?: (hostname: string) => Promise<string[]>;
}

/** Fallback origin; a deployment must pin `GRAPHEWAY_DEMO_ORIGIN`. */
const FALLBACK_ORIGIN = "https://demo.invalid";

/** Deno Deploy's forwarded header first, then the entry's socket fallback. */
export const DENO_IP_HEADERS = ["x-forwarded-for", "x-deno-remote-addr"] as const;

export function denoAdapter(env: DenoEnv = {}, options: DenoOptions = {}): DemoAdapter {
  // Deno Deploy exposes no documented public-origin variable, so the recipe
  // requires an explicit `GRAPHEWAY_DEMO_ORIGIN`.
  const origin = absoluteOrigin(env.GRAPHEWAY_DEMO_ORIGIN) ?? FALLBACK_ORIGIN;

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
    name: "deno",
    origin,
    clientIp: (request) => clientIpFrom(request, DENO_IP_HEADERS),
    clock: () => Date.now(),
    store,
    waitUntil: options.waitUntil,
    resolveHost,
    budget: demoBudgetFromEnv(env),
    disabled: truthy(env.GRAPHEWAY_DEMO_DISABLED),
  };
}
