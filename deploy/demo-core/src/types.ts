/**
 * The host contract for the hosted demo.
 *
 * `createHostedDemo(adapter)` accepts one adapter and returns a Web-standard
 * `fetch(Request)`. The core never reads the host's environment, bindings or
 * process: only the thin entry does, at setup, and passes the result here.
 *
 * Required: `name`, `clientIp`, `origin`. Everything else is optional and has
 * a default the core owns.
 */

import type {
  GraphewayConfig,
  KnowledgeGraph,
} from "../../../packages/grapheway/src/core/index.ts";

/** A value a store may return now or on a later turn; the core always awaits. */
export type MaybePromise<T> = T | Promise<T>;

/**
 * The state capability: cache, rate buckets and the daily budget counters.
 *
 * Four primitive operations, no host specifics. Methods may be synchronous
 * (the default in-process store) or return promises (a shared store in a
 * later release); the core always awaits, so both satisfy this contract. `now`
 * is the adapter clock in epoch milliseconds, so expiry maths never reads a
 * global clock.
 */
export interface DemoStore {
  /**
   * True for a store shared by every instance (KV/Upstash). The daily budget
   * then bounds the whole host, so the per-isolate crawl cap is not applied;
   * with the default in-process store it stays per instance.
   */
  readonly shared?: boolean;
  /** Read a value; undefined when absent or expired at `now`. */
  get(key: string, now: number): MaybePromise<unknown>;
  /** Store a value that expires at `expiresAt` (epoch ms). */
  set(key: string, value: unknown, expiresAt: number, now: number): MaybePromise<void>;
  /** Remove a value. */
  delete(key: string): MaybePromise<void>;
  /**
   * Atomically add `amount` to a counter and return the new value. An absent
   * or expired counter starts at `amount` with the supplied expiry; an existing
   * counter keeps its original expiry, so a fixed window does not slide.
   */
  incr(key: string, amount: number, now: number, expiresAt: number): MaybePromise<number>;
}

/** Resource limits for a demo instance. All values are per isolate on Free. */
export interface DemoBudget {
  /** Crawls started per day (UTC). Default 300. */
  dailyCrawls?: number;
  /** Pages fetched per day (UTC). Default 2,400. */
  dailyPages?: number;
  /** Crawls started per isolate per day. Default 20 (the Free-plan backstop). */
  isolateCrawls?: number;
  /** Pages per crawl. Default 8. */
  pagesPerCrawl?: number;
  /** Link depth per crawl. Default 2. */
  maxDepth?: number;
  /** Concurrent fetches per crawl. Default 3. */
  concurrency?: number;
  /** Per-request fetch timeout. Default 8,000 ms. */
  fetchTimeoutMs?: number;
  /** Whole-crawl deadline. Default 15,000 ms; a crawl past it fails closed. */
  crawlDeadlineMs?: number;
  /** How long a failed target stays failed. Default 60,000 ms. */
  negativeTtlMs?: number;
  /** How long a successful snapshot lives. Default 600,000 ms (10 min). */
  cacheTtlMs?: number;
  /** Successful snapshots kept. Default 40; the cache is cleared at the bound. */
  cacheEntries?: number;
  /** Requests per client per window. Default 30. */
  rateLimit?: number;
  /** Rate window. Default 60,000 ms. */
  rateWindowMs?: number;
  /** Entries in the default in-process store. Default 5,000. */
  rateEntries?: number;
}

/** One host, one implementation per capability. */
export interface DemoAdapter {
  /** Stable label for the running host. Diagnostics only. */
  name: string;
  /** Required: the caller's IP, or a shared key when the host cannot tell. */
  clientIp(request: Request): string;
  /** Required: the public origin this demo is served from, pinned by the host. */
  origin: string;
  /** Wall clock in epoch ms. Default `Date.now`. */
  clock?: () => number;
  /** Cache, rate and budget state. Default: bounded in-process memory. */
  store?: DemoStore;
  /** Optional: keep the host's request alive for background work. */
  waitUntil?: (promise: Promise<unknown>) => void;
  /**
   * Optional: every address a target hostname resolves to, for the SSRF guard.
   * Without it the guard checks literals only and the host's egress rules (or
   * a verified network boundary) are the primary control.
   */
  resolveHost?: (hostname: string) => Promise<string[]>;
  /** Optional budget overrides; the ADR-003 defaults apply otherwise. */
  budget?: DemoBudget;
  /** Optional kill switch: when true every route returns 503 + retry-after. */
  disabled?: boolean;
}

/**
 * Everything the cache holds for one target: plain data, JSON-serializable,
 * never a live agent. A crawl is rebuilt from this snapshot on each request.
 */
export interface ProbeSnapshot {
  graph: KnowledgeGraph;
  config: GraphewayConfig;
  /** Epoch ms; the store drops the entry at this instant. */
  expiresAt: number;
}

/** What `createHostedDemo` returns. Nothing else is public. */
export interface HostedDemo {
  fetch(request: Request): Promise<Response>;
}
