/**
 * Small, host-neutral env mapping helpers for the demo entries.
 *
 * This module is not the demo core: entries may read their platform's
 * environment, but the core never does. Every helper is pure and Web-only so
 * the same code runs on an edge isolate and in a Bun test.
 */

import type { DemoBudget } from "../demo-core/src/index.ts";

export type EnvMap = Record<string, string | undefined>;

/** A positive finite integer, or undefined so the core keeps its default. */
export function positiveInteger(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return Math.floor(value);
}

/** `1`, `true`, `yes` or `on`, case-insensitive. */
export function truthy(raw: string | undefined): boolean {
  return /^(1|true|yes|on)$/i.test((raw ?? "").trim());
}

/**
 * Build only the budget overrides present in the environment. An unset or
 * invalid value is omitted, so the core applies the ADR-003 default instead of
 * a NaN cap that would fail open.
 */
export function demoBudgetFromEnv(env: EnvMap): DemoBudget {
  const budget: DemoBudget = {};
  const dailyCrawls = positiveInteger(env.GRAPHEWAY_DEMO_DAILY_CRAWLS);
  const dailyPages = positiveInteger(env.GRAPHEWAY_DEMO_DAILY_PAGES);
  const isolateCrawls = positiveInteger(env.GRAPHEWAY_DEMO_ISOLATE_CRAWLS);
  if (dailyCrawls !== undefined) budget.dailyCrawls = dailyCrawls;
  if (dailyPages !== undefined) budget.dailyPages = dailyPages;
  if (isolateCrawls !== undefined) budget.isolateCrawls = isolateCrawls;
  return budget;
}

/** First non-empty value of a comma-separated forwarded-for header. */
export function firstForwardedIp(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const first = raw.split(",")[0]?.trim();
  return first ? first : undefined;
}

/** Read the first present client IP header, else one shared `unknown` bucket. */
export function clientIpFrom(request: Request, headers: readonly string[]): string {
  for (const header of headers) {
    const value = firstForwardedIp(request.headers.get(header));
    if (value) return value;
  }
  return "unknown";
}

/**
 * Normalize a configured public origin. A bare host gets `https://`; trailing
 * slashes are removed. An empty value is ignored so the next candidate wins.
 */
export function absoluteOrigin(raw: string | undefined): string | undefined {
  const value = (raw ?? "").trim();
  if (!value) return undefined;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return withScheme.replace(/\/+$/, "");
}
