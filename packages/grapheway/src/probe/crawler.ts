/**
 * The crawler: walks a site's pages (BFS, same-origin, robots-lite),
 * extracts knowledge from each, and looks for an OpenAPI spec.
 *
 * Every network boundary is bounded: a per-request timeout and a whole-crawl
 * deadline. A redirect is followed only when the next hop stays on the
 * crawled origin; anything else is a named failure, not a silent fetch.
 */

import { trimTrailingSlashes } from "../core/index.js";
import { matchesRobotsPath } from "../core/robots.ts";
import { extractPage, isFetchableUrl, type PageKnowledge } from "./html.ts";

export interface CrawlOptions {
  /** Max pages to fetch (default 50). */
  maxPages?: number;
  /** Max link depth from the root (default 3). */
  maxDepth?: number;
  /** Concurrent fetches (default 4). */
  concurrency?: number;
  /** Extra fetch headers (e.g. auth for private docs). */
  headers?: Record<string, string>;
  /** Set to false to ignore robots.txt. */
  respectRobots?: boolean;
  /** Abort signal. */
  signal?: AbortSignal;
  /** Per-request timeout in ms (default 10_000). */
  fetchTimeoutMs?: number;
  /** Whole-crawl deadline in ms (default 60_000). */
  crawlDeadlineMs?: number;
}

/** Why a fetch failed, kept so the CLI can say what happened. */
export interface CrawlFailure {
  url: string;
  reason: string;
  /** HTTP status when the failure came from a response. */
  status?: number;
}

export interface CrawlStats {
  fetched: number;
  skippedByRobots: number;
  skippedByDepth: number;
  skippedByLimit: number;
  failed: number;
  /** First failures in crawl order; capped, never a full error log. */
  failures?: CrawlFailure[];
  /** True when the crawl deadline (or a caller signal) stopped the crawl. */
  aborted?: boolean;
  /** Human-readable reason for the early stop. */
  abortReason?: string;
}

export interface CrawlResult {
  /** Fetched pages keyed by normalized URL. */
  pages: Map<string, PageKnowledge>;
  /** OpenAPI spec if one was found (parsed object). */
  openApi?: unknown;
  /** URL the OpenAPI spec was found at. */
  openApiUrl?: string;
  stats: CrawlStats;
}

const DEFAULT_FETCH_TIMEOUT_MS = 10_000;
const DEFAULT_CRAWL_DEADLINE_MS = 60_000;
const MAX_REDIRECTS = 5;
const MAX_RECORDED_FAILURES = 10;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

// Most common first: probing these before the crawl starts is cheap, and
// covers the vast majority of documented APIs. The rest are only tried if
// the common ones all 404, so sites without a spec don't pay for 11 probes.
const OPENAPI_PATHS_COMMON = ["/openapi.json", "/swagger.json", "/api/openapi.json"];
const OPENAPI_PATHS_EXTRA = [
  "/openapi.yaml",
  "/openapi.yml",
  "/swagger.yaml",
  "/swagger.yml",
  "/api/swagger.json",
  "/docs/openapi.json",
  "/v3/api-docs",
  "/api-docs",
];

/** Everything a fetch needs to stay bounded and same-origin. */
interface FetchContext {
  headers: Record<string, string>;
  /** Origin the crawl is allowed to talk to (scheme + host + port). */
  origin: string;
  signal?: AbortSignal;
  deadline: AbortSignal;
  timeoutMs: number;
}

interface FetchOutcome {
  /** URL that produced this outcome (after same-origin redirects). */
  url: string;
  status: number;
  ok: boolean;
  text: string;
  /** Set when `ok` is false. */
  reason?: string;
}

/**
 * Fetch one URL with a per-request timeout and same-origin redirects.
 * Never throws: a failure is returned with a reason so the crawl can report
 * it and decide whether to fail the command.
 */
async function fetchWithStatus(url: string, ctx: FetchContext): Promise<FetchOutcome> {
  const { headers, origin, signal: outer, deadline, timeoutMs } = ctx;
  const controller = new AbortController();
  let timedOut = false;

  const onOuterAbort = () => controller.abort();
  const onDeadline = () => controller.abort();
  // The deadline can fire between two fetches: an already-aborted signal does
  // not emit again, so abort now instead of waiting for a listener that will
  // never run.
  if (deadline.aborted || outer?.aborted) controller.abort();
  outer?.addEventListener("abort", onOuterAbort, { once: true });
  deadline.addEventListener("abort", onDeadline, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const failure = (status: number, reason: string): FetchOutcome => ({
    url,
    status,
    ok: false,
    text: "",
    reason,
  });

  try {
    let current = url;
    for (let hop = 0; ; hop++) {
      const res = await fetch(current, {
        headers: { "user-agent": "grapheway-probe/0.1 (+https://github.com/6yte96/grapheway)", ...headers },
        redirect: "manual",
        signal: controller.signal,
      });

      if (REDIRECT_STATUSES.has(res.status)) {
        const location = res.headers.get("location");
        if (res.body) {
          try {
            await res.body.cancel();
          } catch {
            // The body is unused; a failed cancel is not a crawl failure.
          }
        }
        if (!location) return failure(res.status, `HTTP ${res.status} without a location header`);
        if (hop >= MAX_REDIRECTS) return failure(res.status, `too many redirects (more than ${MAX_REDIRECTS})`);
        let next: URL;
        try {
          next = new URL(location, current);
        } catch {
          return failure(res.status, `invalid redirect target "${location}"`);
        }
        if (next.protocol !== "http:" && next.protocol !== "https:") {
          return failure(res.status, `unsupported redirect scheme ${next.protocol}`);
        }
        if (next.origin !== origin) {
          return failure(res.status, `cross-origin redirect to ${next.origin}`);
        }
        current = next.href;
        continue;
      }

      const text = await res.text();
      if (!res.ok) return { url: current, status: res.status, ok: false, text, reason: `HTTP ${res.status}` };
      return { url: current, status: res.status, ok: true, text };
    }
  } catch {
    const reason = timedOut
      ? `timeout after ${timeoutMs}ms`
      : deadline.aborted
        ? "crawl deadline exceeded"
        : outer?.aborted
          ? "crawl aborted by caller"
          : "network error (DNS or connection failed)";
    return failure(0, reason);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuterAbort);
    deadline.removeEventListener("abort", onDeadline);
  }
}

/** Minimal robots.txt parser: the rules for `*` and `grapheway`. */
export function parseRobots(text: string): string[] {
  const disallowed: string[] = [];
  let currentGroup: string | null = null;
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const [key, ...rest] = line.split(":");
    const value = rest.join(":").trim();
    const k = key?.trim().toLowerCase() ?? "";
    const v = value.toLowerCase();
    if (k === "user-agent") {
      // Only the `*` group and groups naming grapheway apply. GPTBot and
      // ClaudeBot groups are policies for those crawlers, not for this probe.
      currentGroup = v === "*" || v.includes("grapheway") ? v : null;
    } else if (k === "disallow" && currentGroup !== null && value.startsWith("/")) {
      disallowed.push(value);
    }
  }
  return disallowed;
}

/** Does this path match any robots Disallow rule? */
function blockedByRobots(path: string, rules: string[]): boolean {
  if (rules.length === 0) return false;
  const normalized = path.split("#")[0] ?? path;
  return rules.some((r) => matchesRobotsPath(r, normalized));
}

/**
 * Crawl a site. Returns every fetched page + any discovered OpenAPI spec.
 * Pages are keyed by their normalized URL (trailing slash trimmed, hash
 * stripped) so the graph can refer to them canonically.
 */
/** Parse + verify one fetched OpenAPI candidate; returns null when not a spec. */
function tryParseSpec(text: string): unknown | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && (parsed.openapi || parsed.swagger)) return parsed;
    return null;
  } catch {
    return null;
  }
}

export async function crawlSite(origin: string, options: CrawlOptions = {}): Promise<CrawlResult> {
  const maxPages = Number.isFinite(options.maxPages) ? Math.max(1, Math.floor(options.maxPages!)) : 50;
  const maxDepth = Number.isFinite(options.maxDepth) ? Math.max(1, Math.floor(options.maxDepth!)) : 3;
  const concurrency = Number.isFinite(options.concurrency) ? Math.max(1, Math.floor(options.concurrency!)) : 4;
  const fetchTimeoutMs = Number.isFinite(options.fetchTimeoutMs)
    ? Math.max(1, Math.floor(options.fetchTimeoutMs!))
    : DEFAULT_FETCH_TIMEOUT_MS;
  const crawlDeadlineMs = Number.isFinite(options.crawlDeadlineMs)
    ? Math.max(1, Math.floor(options.crawlDeadlineMs!))
    : DEFAULT_CRAWL_DEADLINE_MS;
  const { headers = {}, respectRobots = true, signal } = options;

  const root = trimTrailingSlashes(origin);
  const base = new URL(root);

  // One deadline for the whole crawl; in-flight fetches are aborted with it.
  const deadline = new AbortController();
  const deadlineTimer = setTimeout(() => deadline.abort(), crawlDeadlineMs);
  const ctx: FetchContext = {
    headers,
    origin: base.origin,
    signal,
    deadline: deadline.signal,
    timeoutMs: fetchTimeoutMs,
  };

  try {
    // Robots rules (applied to all paths under the origin).
    let robotsRules: string[] = [];
    if (respectRobots) {
      const robots = await fetchWithStatus(`${root}/robots.txt`, ctx);
      if (robots.ok) robotsRules = parseRobots(robots.text);
    }

    // OpenAPI detection: probe the common paths first; only probe the rest if
    // none of them hit, so sites without a spec don't pay for 11 requests.
    // A probed path is subject to the same robots rules as a page: a blanket
    // `Disallow: /` must produce zero spec requests (BUG-11).
    let openApi: unknown;
    let openApiUrl: string | undefined;
    const probeBatch = async (paths: string[]): Promise<boolean> => {
      const allowed = paths.filter((p) => !blockedByRobots(p, robotsRules));
      if (allowed.length === 0) return false;
      const results = await Promise.all(
        allowed.map(async (p) => ({ p, res: await fetchWithStatus(`${root}${p}`, ctx) })),
      );
      for (const { p, res } of results) {
        if (!res.ok) continue;
        const spec = tryParseSpec(res.text);
        if (spec) {
          openApi = spec;
          openApiUrl = `${root}${p}`;
          return true;
        }
      }
      return false;
    };
    const found = await probeBatch(OPENAPI_PATHS_COMMON);
    if (!found) await probeBatch(OPENAPI_PATHS_EXTRA);

    const pages = new Map<string, PageKnowledge>();
    const stats: CrawlStats = {
      fetched: 0,
      skippedByRobots: 0,
      skippedByDepth: 0,
      skippedByLimit: 0,
      failed: 0,
      failures: [],
    };

    const recordFailure = (url: string, outcome: FetchOutcome) => {
      stats.failed++;
      if (stats.failures && stats.failures.length < MAX_RECORDED_FAILURES) {
        stats.failures.push({
          url,
          reason: outcome.reason ?? `HTTP ${outcome.status}`,
          status: outcome.status > 0 ? outcome.status : undefined,
        });
      }
    };

    const normalize = (u: URL): string => {
      u.hash = "";
      // The crawl root is queued without a trailing slash. Canonicalize the
      // origin path the same way, so a link back to "/" compares equal to the
      // root instead of queueing it a second time as `origin/`.
      if (u.pathname === "/" && !u.search) return u.origin;
      let href = u.href;
      if (u.pathname !== "/" && href.endsWith("/")) href = href.slice(0, -1);
      return href;
    };

    const queue: Array<{ url: string; depth: number }> = [{ url: root, depth: 0 }];
    const queued = new Set<string>([root]);

    // Workers pull from the queue; the crawl ends when it's empty and all
    // in-flight fetches have resolved.
    let active = 0;
    let settled = false;
    let aborted = false;
    let resolveDone: (() => void) | undefined;
    const done = new Promise<void>((r) => (resolveDone = r));

    const maybeFinish = () => {
      if (settled) return;
      if (queue.length === 0 && active === 0) {
        settled = true;
        resolveDone?.();
      }
    };

    const markAborted = (reason: string) => {
      if (aborted) return;
      aborted = true;
      stats.aborted = true;
      stats.abortReason = reason;
      queue.length = 0;
    };

    const worker = async () => {
      for (;;) {
        if (aborted) {
          maybeFinish();
          return;
        }
        if (deadline.signal.aborted) {
          markAborted(`crawl deadline of ${crawlDeadlineMs}ms exceeded`);
          maybeFinish();
          return;
        }
        if (signal?.aborted) {
          markAborted("crawl aborted by caller");
          maybeFinish();
          return;
        }
        const next = queue.shift();
        if (!next) {
          maybeFinish();
          return;
        }
        const u = new URL(next.url);
        const path = u.pathname + u.search;

        if (blockedByRobots(path, robotsRules)) {
          stats.skippedByRobots++;
          continue;
        }
        if (next.depth > maxDepth) {
          stats.skippedByDepth++;
          continue;
        }
        // Reserve a slot for every in-flight fetch, not only the pages that
        // have already landed: with concurrency 3 the old check could overshoot
        // maxPages by two and break a host's hard page budget.
        if (pages.size + active >= maxPages) {
          stats.skippedByLimit++;
          continue;
        }

        active++;
        const res = await fetchWithStatus(next.url, ctx);
        active--;

        if (deadline.signal.aborted) {
          markAborted(`crawl deadline of ${crawlDeadlineMs}ms exceeded`);
        } else if (signal?.aborted) {
          markAborted("crawl aborted by caller");
        } else if (res.ok && res.status === 200) {
          const canonical = normalize(u);
          const page = extractPage(res.text, u);
          // Use the same canonical string as the page URL, so the graph does
          // not add a second page node for the root (`origin` + `origin/`).
          page.url = canonical;
          // A nav link back to the crawl root must target the root node too.
          for (const link of page.links) {
            if (link.internal && normalize(new URL(link.url)) === root) link.url = root;
          }
          pages.set(canonical, page);
          stats.fetched++;

          // Enqueue internal links (BFS), stopping at the page budget.
          if (next.depth < maxDepth && pages.size < maxPages) {
            for (const link of page.links) {
              if (!link.internal) continue;
              const target = new URL(link.url);
              if (!isFetchableUrl(target, base.origin)) continue;
              const norm = normalize(target);
              if (queued.has(norm)) continue;
              queued.add(norm);
              queue.push({ url: norm, depth: next.depth + 1 });
            }
          }
        } else {
          recordFailure(next.url, res);
        }
        maybeFinish();
      }
    };

    const workers = Array.from({ length: Math.max(1, concurrency) }, worker);
    await done;
    await Promise.all(workers);

    return { pages, openApi, openApiUrl, stats };
  } finally {
    clearTimeout(deadlineTimer);
  }
}
