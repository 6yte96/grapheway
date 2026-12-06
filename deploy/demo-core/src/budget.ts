/**
 * The Free-plan resource budget, enforced in the core before any fetch.
 *
 * On Cloudflare Free there is no shared counter, so every counter here is
 * per isolate. The 300/day crawl and 2,400/day page numbers bound an isolate;
 * they are not a global budget, and the docs must say so. A true global
 * budget needs a shared store (0.4.1 and later).
 *
 * Fail-closed: a denied request or a failed store call returns 503 with a
 * `retry-after`; it never degrades into an uncounted crawl.
 */

import { DemoUnavailableError } from "./errors.ts";
import type { DemoBudget, DemoStore } from "./types.ts";

/** Every budget field, resolved. `Required` on the interface above. */
export type ResolvedBudget = Required<DemoBudget>;

/** ADR-003 §4 values. The 8-page cap replaces 0.3.2's 12. */
export const DEFAULT_BUDGET: ResolvedBudget = Object.freeze({
  dailyCrawls: 300,
  dailyPages: 2_400,
  isolateCrawls: 20,
  pagesPerCrawl: 8,
  maxDepth: 2,
  concurrency: 3,
  fetchTimeoutMs: 8_000,
  crawlDeadlineMs: 15_000,
  negativeTtlMs: 60_000,
  cacheTtlMs: 600_000,
  cacheEntries: 40,
  rateLimit: 30,
  rateWindowMs: 60_000,
  rateEntries: 5_000,
});

/** A guarded store call: converts any store throw into a 503. */
export type StoreCall = <T>(work: () => T | Promise<T>) => Promise<T>;

/**
 * Merge host overrides onto the defaults, ignoring anything that is not a
 * positive finite number.
 *
 * An undefined, NaN or negative override must never disable a cap: a host that
 * forwards an unset env var would otherwise turn `pagesPerCrawl` into NaN and
 * fail open. Invalid values fall back to the default, which is fail-closed.
 */
export function resolveBudget(overrides: DemoBudget = {}): ResolvedBudget {
  const resolved: ResolvedBudget = { ...DEFAULT_BUDGET };
  for (const key of Object.keys(DEFAULT_BUDGET) as Array<keyof DemoBudget>) {
    const value = overrides[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      resolved[key] = Math.floor(value);
    }
  }
  return resolved;
}

/** The UTC day window and the seconds until it resets. */
export function dayWindow(now: number): { key: string; resetAt: number; retryAfter: number } {
  const date = new Date(now);
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const resetAt = start + 86_400_000;
  return {
    key: new Date(start).toISOString().slice(0, 10),
    resetAt,
    retryAfter: Math.max(1, Math.ceil((resetAt - now) / 1000)),
  };
}

/**
 * Validate a store counter before it is used as a limit.
 *
 * A host-supplied or corrupted store can return a non-numeric value; treating
 * it as `NaN` makes every comparison false and silently disables the cap. The
 * documented contract is fail-closed, so a bad counter is a 503 (BUG-33).
 */
function asCount(value: unknown, now: number): number {
  const count = Number(value);
  if (!Number.isFinite(count)) {
    throw new DemoUnavailableError("demo state unavailable", dayWindow(now).retryAfter);
  }
  return count;
}

/**
 * Reserve `attempted` page slots from the daily page budget and return the
 * number actually won. The reservation is one atomic `incr`, so concurrent
 * crawls or markdown reads cannot read the same stale count. A full budget is
 * a 503 and the reservation is handed back before refusing.
 *
 * Exported because a cold shared-store instance charges a single live page
 * read through the same counter as a crawl (BUG-32), not a crawl reservation.
 */
export async function reservePages(
  store: DemoStore,
  budget: ResolvedBudget,
  now: number,
  attempted: number,
  call: StoreCall,
): Promise<number> {
  const day = dayWindow(now);
  const pageKey = `budget:pages:${day.key}`;
  const after = asCount(await call(() => store.incr(pageKey, attempted, now, day.resetAt)), now);
  const usedBefore = after - attempted;
  if (usedBefore >= budget.dailyPages) {
    // Nothing is left: hand the whole reservation back before refusing.
    await call(() => store.incr(pageKey, -attempted, now, day.resetAt));
    throw new DemoUnavailableError("daily page budget exhausted", day.retryAfter);
  }
  const allowed = Math.min(attempted, budget.dailyPages - usedBefore);
  if (allowed < attempted) {
    // Another caller already holds the rest of the day; keep only what we won.
    await call(() => store.incr(pageKey, -(attempted - allowed), now, day.resetAt));
  }
  return allowed;
}

/**
 * Reserve one crawl and its page allowance; returns the hard page cap.
 *
 * The page check runs first so a full page budget does not spend a crawl
 * counter. The reservation itself is one atomic `incr` of the whole per-crawl
 * allowance: because `incr` returns the value after our addition, the amount
 * already spent is recoverable from the result, so two crawls can no longer
 * read the same stale count and each claim a full allowance. The excess is
 * refunded immediately and the crawl that lost the race continues with only
 * the slots that were actually free. A later `adjustPages` refunds the pages
 * the crawl did not use, as before.
 */
export async function reserveCrawl(
  store: DemoStore,
  budget: ResolvedBudget,
  now: number,
  call: StoreCall,
): Promise<number> {
  const day = dayWindow(now);
  const pageKey = `budget:pages:${day.key}`;

  const attempted = budget.pagesPerCrawl;
  const allowed = await reservePages(store, budget, now, attempted, call);

  try {
    const crawls = asCount(
      await call(() => store.incr(`budget:crawls:${day.key}`, 1, now, day.resetAt)),
      now,
    );
    if (crawls > budget.dailyCrawls) {
      throw new DemoUnavailableError("daily crawl budget exhausted", day.retryAfter);
    }

    // The isolate cap is the Free-plan backstop for an in-process counter. A
    // shared store already bounds the whole host with `dailyCrawls`, so the
    // cap would only make the shared budget unreachable.
    if (!store.shared) {
      const isolate = asCount(
        await call(() => store.incr(`budget:isolate:${day.key}`, 1, now, day.resetAt)),
        now,
      );
      if (isolate > budget.isolateCrawls) {
        throw new DemoUnavailableError("per-isolate crawl cap reached", day.retryAfter);
      }
    }
  } catch (err) {
    // The crawl is refused after the pages were reserved: return them.
    await call(() => store.incr(pageKey, -allowed, now, day.resetAt));
    throw err;
  }

  return allowed;
}

/** Apply a signed page delta: negative refunds pages the crawl did not use. */
export async function adjustPages(
  store: DemoStore,
  now: number,
  delta: number,
  call: StoreCall,
): Promise<void> {
  if (delta === 0) return;
  const day = dayWindow(now);
  await call(async () => {
    asCount(await store.incr(`budget:pages:${day.key}`, delta, now, day.resetAt), now);
  });
}

/**
 * 30 requests per client per fixed minute, shared by every expensive route.
 * Uses the store's atomic increment so a shared store can enforce the same
 * rule exactly.
 */
export async function consumeRate(
  store: DemoStore,
  budget: ResolvedBudget,
  client: string,
  now: number,
  call: StoreCall,
): Promise<{ limited: boolean; retryAfter: number }> {
  const reset = now + budget.rateWindowMs;
  const count = asCount(await call(() => store.incr(`rate:${client}`, 1, now, reset)), now);
  if (count <= budget.rateLimit) return { limited: false, retryAfter: 0 };
  return { limited: true, retryAfter: Math.max(1, Math.ceil((reset - now) / 1000)) };
}
