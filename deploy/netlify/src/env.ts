/**
 * Netlify host mapping for the demo core.
 *
 * Netlify Functions v2 pass a Web `Request` and a `Context` with `ip` and
 * `waitUntil`. `config.path = "/*"` routes every path to the one function.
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

export type NetlifyEnv = EnvMap;

export interface NetlifyContext {
  ip?: string;
  waitUntil?: (promise: Promise<unknown>) => void;
}

export interface NetlifyOptions {
  fetch?: typeof fetch;
  waitUntil?: (promise: Promise<unknown>) => void;
  resolveHost?: (hostname: string) => Promise<string[]>;
}

/** Fallback origin; a deployment should always pin `GRAPHEWAY_DEMO_ORIGIN`. */
const FALLBACK_ORIGIN = "https://demo.invalid";

/**
 * The `context.ip` identity first (the entry always rebuilds this header), then
 * Netlify's own connection header for runtimes that only expose that. The
 * platform header is trusted only when `context.ip` is absent; the entry
 * assumes Netlify overwrites an inbound copy (ADR-003 §7).
 */
export const NETLIFY_IP_HEADERS = ["x-netlify-client-ip", "x-nf-client-connection-ip"] as const;

export function netlifyAdapter(env: NetlifyEnv = {}, options: NetlifyOptions = {}): DemoAdapter {
  const origin =
    absoluteOrigin(env.GRAPHEWAY_DEMO_ORIGIN) ??
    absoluteOrigin(env.URL) ??
    absoluteOrigin(env.DEPLOY_PRIME_URL) ??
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
    name: "netlify",
    origin,
    clientIp: (request) => clientIpFrom(request, NETLIFY_IP_HEADERS),
    clock: () => Date.now(),
    store,
    waitUntil: options.waitUntil,
    resolveHost,
    budget: demoBudgetFromEnv(env),
    disabled: truthy(env.GRAPHEWAY_DEMO_DISABLED),
  };
}

/**
 * Copy the trusted `context.ip` into the adapter's identity header.
 *
 * `x-netlify-client-ip` is the entry's own internal name, so a client can set
 * it; the entry deletes any inbound copy before writing the trusted value.
 * Without `context.ip` the header is left absent and the adapter falls back to
 * the platform header. Rebuilding the request keeps the body intact.
 */
export function withClientIp(request: Request, context: NetlifyContext): Request {
  const headers = new Headers(request.headers);
  headers.delete("x-netlify-client-ip");
  const ip = context.ip?.trim();
  if (ip) headers.set("x-netlify-client-ip", ip);
  // `new Request(input, { headers })` unions the init headers with the input's
  // own rather than replacing them, so the stale inbound copy survives the
  // constructor. Clear it on the rebuilt request too.
  const rebuilt = new Request(request, { headers });
  rebuilt.headers.delete("x-netlify-client-ip");
  if (ip) rebuilt.headers.set("x-netlify-client-ip", ip);
  return rebuilt;
}
