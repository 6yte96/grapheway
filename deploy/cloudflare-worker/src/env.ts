/**
 * Cloudflare Worker host mapping for the demo core.
 *
 * This is the only file that knows Cloudflare: the IP header, `waitUntil`,
 * and the deployment environment. It has no routes, statuses or crawl rules.
 */

import type { DemoAdapter, DemoBudget } from "../../demo-core/src/index.ts";

const DEFAULT_ORIGIN = "https://grapheway-mcp.usmani3923.workers.dev";

export interface WorkerEnv {
  GRAPHEWAY_DEMO_ORIGIN?: string;
  GRAPHEWAY_DEMO_DAILY_CRAWLS?: string;
  GRAPHEWAY_DEMO_DAILY_PAGES?: string;
  GRAPHEWAY_DEMO_ISOLATE_CRAWLS?: string;
  GRAPHEWAY_DEMO_DISABLED?: string;
}

export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

function positive(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function truthy(raw: string | undefined): boolean {
  return /^(1|true|yes|on)$/i.test((raw ?? "").trim());
}

/** Build the adapter from the deployment environment, once per isolate. */
export function cloudflareAdapter(env: WorkerEnv = {}, ctx?: WorkerContext): DemoAdapter {
  const budget: DemoBudget = {
    dailyCrawls: positive(env.GRAPHEWAY_DEMO_DAILY_CRAWLS, 300),
    dailyPages: positive(env.GRAPHEWAY_DEMO_DAILY_PAGES, 2_400),
    isolateCrawls: positive(env.GRAPHEWAY_DEMO_ISOLATE_CRAWLS, 20),
  };

  return {
    name: "cloudflare-worker",
    origin: env.GRAPHEWAY_DEMO_ORIGIN || DEFAULT_ORIGIN,
    clientIp: (request) => request.headers.get("cf-connecting-ip") ?? "unknown",
    clock: () => Date.now(),
    waitUntil: ctx ? (promise) => ctx.waitUntil(promise) : undefined,
    budget,
    disabled: truthy(env.GRAPHEWAY_DEMO_DISABLED),
  };
}
