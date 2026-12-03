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
 * Netlify's own connection header first; the second name is set by the entry
 * from `context.ip` when the platform header is unavailable.
 */
export const NETLIFY_IP_HEADERS = ["x-nf-client-connection-ip", "x-netlify-client-ip"] as const;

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
 * Add `context.ip` as a header when the platform did not already provide one,
 * so the adapter can stay one instance per isolate instead of one per request.
 */
export function withClientIp(request: Request, context: NetlifyContext): Request {
  if (request.headers.get("x-nf-client-connection-ip") || request.headers.get("x-netlify-client-ip")) {
    return request;
  }
  const ip = context.ip?.trim();
  if (!ip) return request;
  const headers = new Headers(request.headers);
  headers.set("x-netlify-client-ip", ip);
  return new Request(request, { headers });
}
