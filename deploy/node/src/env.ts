/**
 * Node/Bun host mapping for the demo core.
 *
 * This is the only runtime-aware file: the public origin, the client identity,
 * the optional Upstash store and the DoH resolver. It has no routes, statuses
 * or crawl rules.
 *
 * Identity: the server (`server.ts`) deletes any client-supplied copy of
 * `x-grapheway-node-addr` and writes the socket address there, so the adapter
 * can trust that one header. `x-forwarded-for` is used only when the operator
 * sets `GRAPHEWAY_DEMO_TRUST_PROXY=1` behind a proxy that overwrites it.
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

export type NodeEnv = EnvMap;

export interface NodeOptions {
  /** Injectable fetch for the store and the resolver in tests. */
  fetch?: typeof fetch;
  /** Injectable resolver for tests; overrides the DoH default. */
  resolveHost?: (hostname: string) => Promise<string[]>;
}

/** The internal header the Node server owns; a client copy is always deleted. */
export const NODE_ADDR_HEADER = "x-grapheway-node-addr";

const DEFAULT_PORT = 3000;

/**
 * The public origin this process advertises. An unpinned run is a local
 * listener, so the fallback is `http://localhost:<PORT>`; a deployment must
 * pin `GRAPHEWAY_DEMO_ORIGIN` to the URL users see.
 */
export function nodeOrigin(env: NodeEnv = {}): string {
  return absoluteOrigin(env.GRAPHEWAY_DEMO_ORIGIN) ?? `http://localhost:${env.PORT?.trim() || DEFAULT_PORT}`;
}

export function nodeAdapter(env: NodeEnv = {}, options: NodeOptions = {}): DemoAdapter {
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
    name: "node",
    origin: nodeOrigin(env),
    clientIp: (request) => clientIpFrom(request, [NODE_ADDR_HEADER]),
    clock: () => Date.now(),
    store,
    resolveHost,
    budget: demoBudgetFromEnv(env),
    disabled: truthy(env.GRAPHEWAY_DEMO_DISABLED),
  };
}
