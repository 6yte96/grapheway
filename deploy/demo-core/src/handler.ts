/**
 * The hosted demo core: one implementation, any host.
 *
 * `createHostedDemo(adapter)` returns a Web-standard `fetch(Request)`. It
 * probes a target site (same-origin, robots-aware, budgeted), builds the
 * knowledge graph and serves the grapheway MCP surface for that URL.
 *
 * The core reads no environment, bindings, process or host global. Every
 * host-specific detail arrives through the adapter. The only globals used are
 * Web standards the runtime must already provide: `fetch`, `Request`,
 * `Response`, `URL` and `crypto`.
 */

import {
  crawlSite,
  type CrawlResult,
} from "../../../packages/grapheway/src/probe/crawler.ts";
import {
  buildFromCrawl,
  emptyProbeReason,
} from "../../../packages/grapheway/src/probe/graph.ts";
import { htmlToMarkdown } from "../../../packages/grapheway/src/probe/html.ts";
import {
  GRAPHEWAY_VERSION,
  isPrivateHost,
  trimTrailingSlashes,
  type GraphewayConfig,
  type KnowledgeGraph,
} from "../../../packages/grapheway/src/core/index.ts";
import { buildManifest } from "../../../packages/grapheway/src/core/manifest.ts";
import { createGrapheway } from "../../../packages/grapheway/src/web/handler.ts";
import { handleMcpMessage, type McpDeps } from "../../../packages/grapheway/src/web/mcp.ts";
import { buildViewerHtml } from "../../../packages/grapheway/src/web/viewer.ts";
import {
  adjustPages,
  consumeRate,
  dayWindow,
  reserveCrawl,
  reservePages,
  resolveBudget,
  type ResolvedBudget,
  type StoreCall,
} from "./budget.ts";
import { DemoUnavailableError, EmptyProbeError } from "./errors.ts";
import { bareHost, isSafeUrl } from "./ssrf.ts";
import { createMemoryStore } from "./store.ts";
import type {
  DemoAdapter,
  DemoStore,
  HostedDemo,
  ProbeSnapshot,
} from "./types.ts";

const SERVICE_NAME = "Grapheway Hosted MCP";
const SERVICE_TAGLINE = "Any website as a live graph — zero install.";
const SERVICE_SUMMARY =
  "A hosted grapheway MCP endpoint. Pass ?url=<site> to probe any public website into a live knowledge graph and use it as an MCP server. Same-origin crawl, robots.txt respected, 8-page budget, 10-minute cache. No account, no tracking.";

const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, mcp-session-id, x-grapheway-url",
  "access-control-expose-headers": "mcp-session-id, x-grapheway-target",
};

/**
 * Canonical form of a target, used only for cache keys.
 *
 * The WHATWG parser collapses case, the default port and dot segments, and a
 * fragment is never sent to a server. Removing the fragment and the trailing
 * slashes means one site has one snapshot however the `?url=` is spelled
 * (BUG-22). The parser still keeps a trailing dot on the hostname and an empty
 * query delimiter in `href`, neither of which is part of the resource
 * identity, so both are removed here (BUG-31). The raw string is kept for
 * display and for the advertised links.
 */
export function canonicalTarget(target: string): string {
  try {
    const url = new URL(target);
    url.hash = "";
    if (url.hostname) url.hostname = url.hostname.replace(/\.+$/, "");
    const href = url.href;
    return trimTrailingSlashes(!url.search && href.endsWith("?") ? href.slice(0, -1) : href);
  } catch {
    return trimTrailingSlashes(target);
  }
}

/** Cache key for one target. Exported so tests can inspect the snapshot. */
export function demoCacheKey(target: string): string {
  return `cache:${canonicalTarget(target)}`;
}

/** Negative-cache key for one target. */
export function demoNegativeKey(target: string): string {
  return `neg:${canonicalTarget(target)}`;
}

/**
 * Page-body key for one crawled page.
 *
 * Page bodies back markdown reads inside one demo instance only: they live in
 * a bounded in-process map, not in `DemoStore`, so a shared KV/Upstash store
 * never persists raw HTML (ADR-003 §3, KV size limits). The key is still
 * canonical so a respelling reads the same body.
 */
export function demoPageKey(target: string, path: string): string {
  return `${canonicalTarget(target)}:${path}`;
}

type Agent = ReturnType<typeof createGrapheway>;

interface ProbeEntry {
  agent: Agent;
  graph: KnowledgeGraph;
  /**
   * Set when a live page read was refused by the daily page budget, so the
   * `/mcp` route can turn the swallowed action error into the honest 503.
   */
  pageBudget?: { error?: DemoUnavailableError };
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      ...CORS,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });
}

function text(body: string, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      ...CORS,
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });
}

/** The viewer is inline-only; it needs no third-party connect or script. */
const VIEWER_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
  "connect-src 'self'; img-src 'self' data:; base-uri 'none'; " +
  "form-action 'none'; frame-ancestors 'none'";

/** The interactive graph viewer (self-contained HTML, zero dependencies). */
function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      ...CORS,
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": VIEWER_CSP,
      "x-content-type-options": "nosniff",
    },
  });
}

async function callAction(agent: Agent, name: string, args: Record<string, unknown>): Promise<unknown> {
  const res = await agent.handler({
    method: "POST",
    url: "/agent/action",
    headers: { "content-type": "application/json" },
    body: { name, arguments: args },
  });
  const data = JSON.parse(res.body) as { ok?: boolean; result?: unknown; error?: string };
  if (!data.ok) throw new Error(data.error ?? `Action ${name} failed`);
  return data.result;
}

function depsFor(entry: ProbeEntry): McpDeps {
  return {
    manifest: entry.agent.manifest,
    graph: entry.graph,
    runAction: (name, args) => callAction(entry.agent, name, args),
    readNode: async (id) => {
      try {
        const page = await callAction(entry.agent, "get_page", { url: id });
        if (typeof page === "string") return page;
      } catch {
        // fall through
      }
      const res = await entry.agent.handler({
        method: "GET",
        url: `/graph/v1/node?id=${encodeURIComponent(id)}`,
        headers: {},
      });
      return res.body;
    },
  };
}

/** The demo's own config, at the public origin the host pinned. */
function demoConfig(origin: string): GraphewayConfig {
  return {
    name: SERVICE_NAME,
    url: origin,
    tagline: SERVICE_TAGLINE,
    summary: SERVICE_SUMMARY,
    capabilities: ["probe", "graph", "mcp", "markdown", "search"],
  };
}

function discoveryFor(origin: string) {
  return {
    protocol: "grapheway",
    version: GRAPHEWAY_VERSION,
    name: SERVICE_NAME,
    url: origin,
    tagline: SERVICE_TAGLINE,
    summary: SERVICE_SUMMARY,
    capabilities: ["probe", "graph", "mcp", "markdown", "search"],
    graph: { nodes: 0, edges: 0, nodeTypes: [], edgeTypes: [] },
    endpoints: {
      manifest: `${origin}/agent`,
      graph: `${origin}/graph/v1?url=<site>`,
      graphData: `${origin}/graph/v1/graph?url=<site>`,
      viewer: `${origin}/graph?url=<site>`,
      mcp: `${origin}/mcp?url=<site>`,
      actions: `${origin}/mcp?url=<site>`,
    },
    auth: "open",
    poweredBy: { name: "grapheway", url: "https://github.com/6yte96/grapheway", install: "npx grapheway init" },
  };
}

/** Create the hosted demo for one adapter. */
export function createHostedDemo(adapter: DemoAdapter): HostedDemo {
  const budget: ResolvedBudget = resolveBudget(adapter.budget);
  const clock = adapter.clock ?? (() => Date.now());
  const store: DemoStore = adapter.store ?? createMemoryStore(budget.rateEntries);
  const origin = trimTrailingSlashes(adapter.origin);
  const inflight = new Map<string, Promise<ProbeSnapshot>>();

  // Crawled HTML stays instance-local: it is an optimization for markdown
  // reads, never shared state, and a shared store must not persist it.
  const pageEntries = new Map<string, { html: string; expiresAt: number }>();
  const pageEntryLimit = Math.max(1, budget.cacheEntries * budget.pagesPerCrawl);

  function readPage(target: string, path: string, now: number): string | undefined {
    const key = demoPageKey(target, path);
    const entry = pageEntries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      pageEntries.delete(key);
      return undefined;
    }
    return entry.html;
  }

  function writePage(target: string, path: string, html: string, expiresAt: number, now: number): void {
    const key = demoPageKey(target, path);
    if (!pageEntries.has(key)) {
      for (const [existing, entry] of pageEntries) {
        if (entry.expiresAt <= now) pageEntries.delete(existing);
      }
      while (pageEntries.size >= pageEntryLimit) {
        const oldest = pageEntries.keys().next().value;
        if (oldest === undefined) break;
        pageEntries.delete(oldest);
      }
    }
    pageEntries.set(key, { html, expiresAt });
  }

  /** Any state-store throw is a 503: the demo cannot count, so it refuses. */
  const call: StoreCall = async <T>(work: () => T | Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (err) {
      if (err instanceof DemoUnavailableError) throw err;
      throw new DemoUnavailableError("demo state unavailable", dayWindow(clock()).retryAfter);
    }
  };

  async function readCache(key: string, now: number): Promise<ProbeSnapshot | undefined> {
    return (await call(() => store.get(demoCacheKey(key), now))) as ProbeSnapshot | undefined;
  }

  async function writeCache(key: string, snapshot: ProbeSnapshot, now: number): Promise<void> {
    const indexKey = "cache:index";
    const index = await call(async () => {
      const raw = (await store.get(indexKey, now)) as string[] | undefined;
      const keys = Array.isArray(raw) ? raw.filter((existing) => existing !== demoCacheKey(key)) : [];
      if (keys.length >= budget.cacheEntries) {
        for (const existing of keys) await store.delete(existing);
        return [];
      }
      return keys;
    });
    await call(() => store.set(demoCacheKey(key), snapshot, snapshot.expiresAt, now));
    index.push(demoCacheKey(key));
    await call(() => store.set(indexKey, index, Number.MAX_SAFE_INTEGER, now));
  }

  async function readNegative(key: string, now: number): Promise<string | undefined> {
    return (await call(() => store.get(demoNegativeKey(key), now))) as string | undefined;
  }

  async function writeNegative(key: string, message: string, now: number): Promise<void> {
    const indexKey = "neg:index";
    const index = await call(async () => {
      const raw = (await store.get(indexKey, now)) as string[] | undefined;
      const keys = Array.isArray(raw) ? raw.filter((existing) => existing !== demoNegativeKey(key)) : [];
      if (keys.length >= budget.cacheEntries) {
        for (const existing of keys) await store.delete(existing);
        return [];
      }
      return keys;
    });
    await call(() => store.set(demoNegativeKey(key), message, now + budget.negativeTtlMs, now));
    index.push(demoNegativeKey(key));
    await call(() => store.set(indexKey, index, Number.MAX_SAFE_INTEGER, now));
  }

  /** Rebuild the runtime agent from a plain snapshot. Nothing live is cached. */
  function entryFor(snapshot: ProbeSnapshot): ProbeEntry {
    const root = trimTrailingSlashes(snapshot.config.url);
    const pageBudget: { error?: DemoUnavailableError } = {};
    const agent = createGrapheway(snapshot.config, {
      graph: { builder: () => snapshot.graph },
      getPageMarkdown: async (path: string) => {
        let normalized: string;
        try {
          normalized = new URL(path, root).pathname;
        } catch {
          normalized = path.startsWith("/") ? path : `/${path}`;
        }
        const cached = readPage(root, normalized, clock());
        if (typeof cached === "string") return htmlToMarkdown(cached);

        // A cold shared-store instance does not have the crawl's page bodies:
        // this is a live page fetch, so it must win a page slot from the same
        // daily counter as the crawl (BUG-32). Exhausted budget is a 503.
        let allowed: number;
        try {
          allowed = await reservePages(store, budget, clock(), 1, call);
        } catch (err) {
          if (err instanceof DemoUnavailableError) pageBudget.error = err;
          throw err;
        }

        let res: Response;
        try {
          // Never follow a redirect here: a page could point at a private
          // address, and this path bypasses the crawler's same-origin guard.
          res = await fetch(`${root}${normalized}`, {
            headers: { "user-agent": `grapheway-hosted/${GRAPHEWAY_VERSION}` },
            redirect: "error",
          });
        } catch (err) {
          await adjustPages(store, clock(), -allowed, call);
          throw err;
        }
        if (!res.ok) {
          await adjustPages(store, clock(), -allowed, call);
          // Throw rather than return null: the action's null fallback would
          // fetch again, outside the page budget.
          throw new Error(`Failed to fetch ${root}${normalized}: HTTP ${res.status}`);
        }
        try {
          const html = await res.text();
          writePage(root, normalized, html, snapshot.expiresAt, clock());
          return htmlToMarkdown(html);
        } catch (err) {
          await adjustPages(store, clock(), -allowed, call);
          throw err;
        }
      },
    });
    return { agent, graph: snapshot.graph, pageBudget };
  }

  async function loadSnapshot(target: string): Promise<ProbeSnapshot> {
    const key = canonicalTarget(target);
    const now = clock();
    const hit = await readCache(key, now);
    if (hit) return hit;
    const cachedFailure = await readNegative(key, now);
    if (cachedFailure) throw new EmptyProbeError(cachedFailure);

    const pending = inflight.get(key);
    if (pending) return pending;

    const work = (async (): Promise<ProbeSnapshot> => {
      const started = clock();
      const pagesAllowed = await reserveCrawl(store, budget, started, call);

      const crawl: CrawlResult = await crawlSite(key, {
        maxPages: pagesAllowed,
        maxDepth: budget.maxDepth,
        concurrency: budget.concurrency,
        fetchTimeoutMs: budget.fetchTimeoutMs,
        crawlDeadlineMs: budget.crawlDeadlineMs,
        headers: { "user-agent": `grapheway-hosted/${GRAPHEWAY_VERSION} (+https://github.com/6yte96/grapheway)` },
      });

      // Refund the page slots the crawl did not use. The charge happened
      // before any fetch, so concurrent targets cannot overspend the day.
      await adjustPages(store, clock(), crawl.pages.size - pagesAllowed, call);

      // A crawl that ran out of time is a refusal, not a partial success.
      // Do not negative-cache it: `retry-after` is the crawl deadline (15 s),
      // while the negative cache lives 60 s, so a cached refusal would answer
      // 502 for a minute after the header promised a retry. A retry re-crawls
      // and gets the same honest 503 while the site is still slow.
      if (crawl.stats.aborted) {
        const message = `the site did not answer within the ${Math.round(budget.crawlDeadlineMs / 1000)}s crawl deadline`;
        throw new DemoUnavailableError(message, Math.ceil(budget.crawlDeadlineMs / 1000));
      }

      // Same rule as BUG-01/BUG-13: zero pages is a failure, never cached as
      // a snapshot and never served as 200.
      if (crawl.pages.size === 0) {
        const message = `no pages could be fetched from ${key}: ${emptyProbeReason(crawl.stats)}`;
        await writeNegative(key, message, clock());
        throw new EmptyProbeError(message);
      }

      const result = buildFromCrawl(
        key,
        [...crawl.pages.values()],
        crawl.openApi,
        crawl.openApiUrl,
        crawl.stats,
      );
      const capturedAt = new Date(clock()).toISOString();
      const graph: KnowledgeGraph = result.graph.meta
        ? { ...result.graph, meta: { ...result.graph.meta, capturedAt } }
        : result.graph;
      const snapshot: ProbeSnapshot = {
        graph,
        config: result.config,
        expiresAt: clock() + budget.cacheTtlMs,
      };
      // Keep the crawled bodies in this instance so `get_page` and
      // resources/read answer from the same crawl without a second fetch. The
      // snapshot store stays plain JSON data only.
      for (const page of crawl.pages.values()) {
        let pagePath: string;
        try {
          pagePath = new URL(page.url).pathname;
        } catch {
          continue;
        }
        writePage(key, pagePath, page.html, snapshot.expiresAt, clock());
      }
      await writeCache(key, snapshot, clock());
      return snapshot;
    })();

    inflight.set(key, work);
    try {
      return await work;
    } finally {
      inflight.delete(key);
    }
  }

  /**
   * Serve a graph route from the snapshot. The demo's own `?url=` target is
   * removed and every other query parameter is forwarded to the shared web
   * handler, so the node/edges/search/path shapes stay the core contract.
   */
  async function proxySnapshotRoute(
    target: string,
    pathname: string,
    params: URLSearchParams,
  ): Promise<Response> {
    const entry = entryFor(await loadSnapshot(target));
    const forwarded = new URLSearchParams(params);
    forwarded.delete("url");
    const query = forwarded.toString();
    const res = await entry.agent.handler({
      method: "GET",
      url: `${pathname}${query ? `?${query}` : ""}`,
      headers: {},
    });
    return new Response(res.body, {
      status: res.status,
      headers: {
        ...CORS,
        ...res.headers,
        "content-type": res.contentType,
        "cache-control": "no-store",
      },
    });
  }

  /** URL safety, including every DNS answer when the host resolves names. */
  async function isSafeTarget(raw: string): Promise<boolean> {
    if (!isSafeUrl(raw)) return false;
    if (!adapter.resolveHost) return true;
    try {
      const addresses = await adapter.resolveHost(bareHost(new URL(raw).hostname));
      if (addresses.length === 0) return false;
      return addresses.every((address) => !isPrivateHost(bareHost(address)));
    } catch {
      return false;
    }
  }

  async function limited(request: Request): Promise<{ retryAfter: number } | null> {
    const client = adapter.clientIp(request) || "unknown";
    const result = await consumeRate(store, budget, client, clock(), call);
    return result.limited ? { retryAfter: result.retryAfter } : null;
  }

  function unavailable(err: DemoUnavailableError, extra: Record<string, string> = {}): Response {
    return json(
      { error: err.message },
      503,
      { "retry-after": String(err.retryAfter), ...extra },
    );
  }

  function unavailableForCatch(err: unknown, extra: Record<string, string> = {}): Response {
    if (err instanceof DemoUnavailableError) return unavailable(err, extra);
    throw err;
  }

  async function handle(request: Request): Promise<Response> {
    if (adapter.disabled) {
      return json(
        { error: "The hosted demo is temporarily disabled" },
        503,
        { "retry-after": "3600" },
      );
    }

    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    // Free: health, discovery and the manifest. The expensive routes below
    // share one per-client budget, so /graph/v1 cannot be used as a free
    // crawler.
    if (url.pathname === "/" || url.pathname === "/health") {
      return json({
        ok: true,
        service: "grapheway-hosted-mcp",
        version: GRAPHEWAY_VERSION,
        usage: "POST /mcp?url=https://docs.example.com",
        discovery: "/.well-known/agent",
        manifest: "/agent",
        install: "npx grapheway init",
        repo: "https://github.com/6yte96/grapheway",
      });
    }

    if (url.pathname === "/.well-known/agent") {
      return json(discoveryFor(origin));
    }

    if (url.pathname === "/agent") {
      return json(buildManifest(demoConfig(origin)));
    }

    if (
      url.pathname === "/graph" ||
      url.pathname === "/graph/v1" ||
      url.pathname === "/graph/v1/graph" ||
      url.pathname === "/graph/v1/node" ||
      url.pathname === "/graph/v1/edges" ||
      url.pathname === "/graph/v1/search" ||
      url.pathname === "/graph/v1/path" ||
      url.pathname === "/agent/info" ||
      url.pathname === "/mcp"
    ) {
      let limit: { retryAfter: number } | null;
      try {
        limit = await limited(request);
      } catch (err) {
        if (err instanceof DemoUnavailableError) return unavailable(err);
        throw err;
      }
      if (limit) {
        return json(
          { error: "Rate limit exceeded — try again in a minute" },
          429,
          { "retry-after": String(limit.retryAfter) },
        );
      }
    }

    // The human viewer: one self-contained HTML page backed by the same
    // cached snapshot. It crawls only when the cache is cold.
    if (url.pathname === "/graph") {
      const target = url.searchParams.get("url") ?? "";
      if (!(await isSafeTarget(target))) return json({ error: "Pass ?url=https://public-site.com" }, 400);
      try {
        await loadSnapshot(target);
        return html(
          buildViewerHtml({
            target,
            mcp: `${origin}/mcp?url=${encodeURIComponent(target)}`,
            events: false,
          }),
        );
      } catch (err) {
        if (err instanceof EmptyProbeError) return json({ error: err.message }, 502);
        return unavailableForCatch(err);
      }
    }

    // The viewer's data calls. Same target contract, SSRF check, budget and
    // cached snapshot as `/graph/v1`; the shared handler owns each shape.
    if (
      url.pathname === "/graph/v1/graph" ||
      url.pathname === "/graph/v1/edges" ||
      url.pathname === "/graph/v1/search" ||
      url.pathname === "/graph/v1/path" ||
      url.pathname === "/agent/info"
    ) {
      const target = url.searchParams.get("url") ?? "";
      if (!(await isSafeTarget(target))) return json({ error: "Pass ?url=https://public-site.com" }, 400);
      try {
        return await proxySnapshotRoute(target, url.pathname, url.searchParams);
      } catch (err) {
        if (err instanceof EmptyProbeError) return json({ error: err.message }, 502);
        return unavailableForCatch(err);
      }
    }

    if (url.pathname === "/graph/v1") {
      const target = url.searchParams.get("url") ?? "";
      if (!(await isSafeTarget(target))) return json({ error: "Pass ?url=https://public-site.com" }, 400);
      try {
        const entry = entryFor(await loadSnapshot(target));
        return json({
          version: 0,
          nodes: entry.graph.nodes.length,
          edges: entry.graph.edges.length,
          nodeTypes: [...new Set(entry.graph.nodes.map((n) => n.type))],
          edgeTypes: [...new Set(entry.graph.edges.map((e) => e.type))],
          node: `/graph/v1/node?url=${encodeURIComponent(target)}&id=<node-id>`,
          mcp: `/mcp?url=${encodeURIComponent(target)}`,
        });
      } catch (err) {
        if (err instanceof EmptyProbeError) return json({ error: err.message }, 502);
        return unavailableForCatch(err);
      }
    }

    if (url.pathname === "/graph/v1/node") {
      const target = url.searchParams.get("url") ?? "";
      if (!(await isSafeTarget(target))) return json({ error: "Pass ?url=https://public-site.com" }, 400);
      const id = url.searchParams.get("id") ?? "";
      try {
        const entry = entryFor(await loadSnapshot(target));
        // Same handler the MCP readNode dep uses, so the node shape, 404 and
        // _meta are the core contract rather than a second implementation.
        const res = await entry.agent.handler({
          method: "GET",
          url: `/graph/v1/node?id=${encodeURIComponent(id)}`,
          headers: {},
        });
        return new Response(res.body, {
          status: res.status,
          headers: { ...CORS, ...res.headers, "content-type": res.contentType },
        });
      } catch (err) {
        if (err instanceof EmptyProbeError) return json({ error: err.message }, 502);
        return unavailableForCatch(err);
      }
    }

    if (url.pathname === "/mcp") {
      const target = url.searchParams.get("url") ?? request.headers.get("x-grapheway-url") ?? "";
      if (!target) {
        return json(
          {
            error: "Missing target URL",
            usage: "POST /mcp?url=https://docs.example.com",
            note: "The URL is the site to probe; the MCP surface is built for that site.",
          },
          400,
        );
      }
      if (!(await isSafeTarget(target))) {
        return json({ error: "Only public http(s) URLs are supported" }, 400);
      }

      if (request.method === "GET") {
        return new Response("event: endpoint\ndata: " + JSON.stringify({ url: `${origin}/mcp?url=${encodeURIComponent(target)}` }) + "\n\n", {
          headers: { ...CORS, "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store" },
        });
      }
      if (request.method !== "POST") return text("Method Not Allowed", 405);

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
      }

      try {
        const entry = entryFor(await loadSnapshot(target));
        const response = await handleMcpMessage(body, depsFor(entry));
        // A cold page read refused by the page budget is swallowed by the
        // JSON-RPC layer; surface it as the honest 503 with retry-after.
        const pageBudgetError = entry.pageBudget?.error;
        if (pageBudgetError) {
          entry.pageBudget!.error = undefined;
          return unavailable(pageBudgetError, { "x-grapheway-target": target });
        }
        if (response === null) return new Response(null, { status: 202, headers: CORS });
        return json(response, 200, {
          "mcp-session-id": crypto.randomUUID(),
          "mcp-protocol-version": "2025-03-26",
          "x-grapheway-target": target,
        });
      } catch (err) {
        if (err instanceof EmptyProbeError) {
          return json({ error: err.message }, 502, { "x-grapheway-target": target });
        }
        if (err instanceof DemoUnavailableError) {
          return unavailable(err, { "x-grapheway-target": target });
        }
        // Log details, return a generic message: raw errors can leak internals.
        console.error("grapheway: MCP request failed", err);
        return json(
          {
            jsonrpc: "2.0",
            id: (body as { id?: unknown } | null)?.id ?? null,
            error: { code: -32603, message: "Internal error" },
          },
          500,
          { "x-grapheway-target": target },
        );
      }
    }

    return json(
      {
        error: "Not found",
        routes: [
          "/",
          "/health",
          "/.well-known/agent",
          "/agent",
          "/graph?url=<site>",
          "/graph/v1?url=<site>",
          "/graph/v1/graph?url=<site>",
          "/graph/v1/node?url=<site>&id=<node-id>",
          "/graph/v1/edges?url=<site>&id=<node-id>",
          "/graph/v1/search?url=<site>&q=<query>",
          "/graph/v1/path?url=<site>&from=<id>&to=<id>",
          "/agent/info?url=<site>",
          "/mcp?url=<site>",
        ],
        install: "npx grapheway init",
      },
      404,
    );
  }

  return { fetch: handle };
}
