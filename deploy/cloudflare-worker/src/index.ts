/**
 * Grapheway Hosted MCP — a zero-install remote MCP endpoint.
 *
 *   POST https://<worker>/mcp?url=https://docs.example.com
 *
 * The Worker probes the target site (same-origin, robots-aware, 12 pages),
 * builds the knowledge graph, and serves the full grapheway MCP surface —
 * graph tools, site actions and markdown resources — for that URL.
 *
 * One endpoint, any website, no install, no account. This is a free demo
 * and a distribution surface for the protocol. It is not a general-purpose
 * open proxy: private/internal hosts are rejected, pages are capped, and
 * results are cached for ten minutes.
 */

import { crawlSite } from "../../../packages/grapheway/src/probe/crawler.ts";
import { buildFromCrawl, emptyProbeReason } from "../../../packages/grapheway/src/probe/graph.ts";
import { htmlToMarkdown } from "../../../packages/grapheway/src/probe/html.ts";
import {
  GRAPHEWAY_VERSION,
  isPrivateHost,
  type GraphewayConfig,
  type KnowledgeGraph,
} from "../../../packages/grapheway/src/core/index.ts";
import { buildManifest } from "../../../packages/grapheway/src/core/manifest.ts";
import { createGrapheway } from "../../../packages/grapheway/src/web/handler.ts";
import { handleMcpMessage, type McpDeps } from "../../../packages/grapheway/src/web/mcp.ts";

const MAX_PAGES = 12;
const TTL_MS = 10 * 60 * 1000;
const MAX_CACHE = 40;
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAP_MAX = 5_000;
const SERVICE_NAME = "Grapheway Hosted MCP";
const SERVICE_TAGLINE = "Any website as a live graph — zero install.";
const SERVICE_SUMMARY =
  "A hosted grapheway MCP endpoint. Pass ?url=<site> to probe any public website into a live knowledge graph and use it as an MCP server. Same-origin crawl, robots.txt respected, 12-page budget, 10-minute cache. No account, no tracking.";

type Agent = ReturnType<typeof createGrapheway>;

interface ProbeEntry {
  agent: Agent;
  graph: KnowledgeGraph;
  expires: number;
}

const probeCache = new Map<string, ProbeEntry>();
const rate = new Map<string, { count: number; reset: number }>();

const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, mcp-session-id, x-grapheway-url",
  "access-control-expose-headers": "mcp-session-id, x-grapheway-target",
};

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

/**
 * Reject loopback, private ranges and metadata hosts (best-effort SSRF guard).
 *
 * The WHATWG URL parser normalizes decimal/hex IPv4 forms and IPv6 literals,
 * so the checks see the canonical address. DNS names are NOT resolved here:
 * Cloudflare's egress rules are the primary control, and a name that resolves
 * to private space is documented residual risk (threat model T1). Redirect
 * hops are not this function's job — the crawler refuses to leave the target
 * origin, so a redirect cannot reach a private address.
 */
export function isSafeUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  if (u.username || u.password) return false;

  const rawHost = u.hostname.toLowerCase();
  const host =
    rawHost.startsWith("[") && rawHost.endsWith("]") ? rawHost.slice(1, -1) : rawHost;
  return !isPrivateHost(host);
}

interface RateEntry {
  count: number;
  reset: number;
}

/** Keep the per-IP map bounded: sweep expired buckets, then drop oldest. */
function sweepRate(now: number): void {
  if (rate.size < RATE_MAP_MAX) return;
  for (const [key, entry] of rate) {
    if (entry.reset <= now) rate.delete(key);
  }
  if (rate.size < RATE_MAP_MAX) return;
  const excess = rate.size - RATE_MAP_MAX + 1;
  let removed = 0;
  for (const key of rate.keys()) {
    if (removed >= excess) break;
    rate.delete(key);
    removed++;
  }
}

/** 30 requests per minute per client IP, shared by every expensive route. */
export function checkRateLimit(ip: string): { limited: boolean; retryAfter: number } {
  const now = Date.now();
  sweepRate(now);
  const entry: RateEntry | undefined = rate.get(ip);
  if (!entry || entry.reset <= now) {
    rate.set(ip, { count: 1, reset: now + RATE_WINDOW_MS });
    return { limited: false, retryAfter: 0 };
  }
  entry.count += 1;
  if (entry.count <= RATE_LIMIT) return { limited: false, retryAfter: 0 };
  return { limited: true, retryAfter: Math.max(1, Math.ceil((entry.reset - now) / 1000)) };
}

/** Current size of the per-IP bucket map (bounded by RATE_MAP_MAX). */
export function rateMapSize(): number {
  return rate.size;
}

/** The crawl fetched nothing; the demo must not present that as success. */
class EmptyProbeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmptyProbeError";
  }
}

async function buildAgent(target: string): Promise<ProbeEntry> {
  const key = target.replace(/\/+$/, "");
  const hit = probeCache.get(key);
  if (hit && hit.expires > Date.now()) return hit;

  const crawl = await crawlSite(key, {
    maxPages: MAX_PAGES,
    maxDepth: 2,
    concurrency: 3,
    headers: { "user-agent": `grapheway-hosted/${GRAPHEWAY_VERSION} (+https://github.com/6yte96/grapheway)` },
  });
  // Same rule as BUG-01: a graph with zero pages is a failure, not a
  // snapshot. Never cache it, never serve it as 200 (BUG-13).
  if (crawl.pages.size === 0) {
    throw new EmptyProbeError(
      `no pages could be fetched from ${key}: ${emptyProbeReason(crawl.stats)}`,
    );
  }
  const result = buildFromCrawl(
    key,
    [...crawl.pages.values()],
    crawl.openApi,
    crawl.openApiUrl,
    crawl.stats,
  );

  const pages = new Map(result.pages.map((p) => [new URL(p.url).pathname, p.html]));
  const agent = createGrapheway(result.config, {
    graph: { builder: () => result.graph },
    getPageMarkdown: async (path: string) => {
      let normalized: string;
      try {
        normalized = new URL(path, key).pathname;
      } catch {
        normalized = path.startsWith("/") ? path : `/${path}`;
      }
      const cached = pages.get(normalized);
      if (cached) return htmlToMarkdown(cached);
      try {
        // Never follow a redirect here: a page could point at a private
        // address, and this path bypasses the crawler's same-origin guard.
        const res = await fetch(`${key}${normalized}`, {
          headers: { "user-agent": `grapheway-hosted/${GRAPHEWAY_VERSION}` },
          redirect: "error",
        });
        if (!res.ok) return null;
        return htmlToMarkdown(await res.text());
      } catch {
        return null;
      }
    },
  });

  const entry: ProbeEntry = { agent, graph: result.graph, expires: Date.now() + TTL_MS };
  if (probeCache.size >= MAX_CACHE) probeCache.clear();
  probeCache.set(key, entry);
  return entry;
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

/** The demo's own config, at the origin it is actually served from. */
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
      mcp: `${origin}/mcp?url=<site>`,
      actions: `${origin}/mcp?url=<site>`,
    },
    auth: "open",
    poweredBy: { name: "grapheway", url: "https://github.com/6yte96/grapheway", install: "npx grapheway init" },
  };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    // Free: health, discovery and the manifest. The expensive routes below
    // share one per-IP budget, so /graph/v1 cannot be used as a free crawler.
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
      return json(discoveryFor(url.origin));
    }

    if (url.pathname === "/agent") {
      return json(buildManifest(demoConfig(url.origin)));
    }

    if (url.pathname === "/graph/v1" || url.pathname === "/graph/v1/node" || url.pathname === "/mcp") {
      const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
      const limit = checkRateLimit(ip);
      if (limit.limited) {
        return json(
          { error: "Rate limit exceeded — try again in a minute" },
          429,
          { "retry-after": String(limit.retryAfter) },
        );
      }
    }

    if (url.pathname === "/graph/v1") {
      const target = url.searchParams.get("url") ?? "";
      if (!isSafeUrl(target)) return json({ error: "Pass ?url=https://public-site.com" }, 400);
      try {
        const entry = await buildAgent(target);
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
        throw err;
      }
    }

    if (url.pathname === "/graph/v1/node") {
      const target = url.searchParams.get("url") ?? "";
      if (!isSafeUrl(target)) return json({ error: "Pass ?url=https://public-site.com" }, 400);
      const id = url.searchParams.get("id") ?? "";
      try {
        const entry = await buildAgent(target);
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
        throw err;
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
      if (!isSafeUrl(target)) return json({ error: "Only public http(s) URLs are supported" }, 400);

      if (request.method === "GET") {
        return new Response("event: endpoint\ndata: " + JSON.stringify({ url: `${url.origin}/mcp?url=${encodeURIComponent(target)}` }) + "\n\n", {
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
        const entry = await buildAgent(target);
        const response = await handleMcpMessage(body, depsFor(entry));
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
          "/graph/v1?url=<site>",
          "/graph/v1/node?url=<site>&id=<node-id>",
          "/mcp?url=<site>",
        ],
        install: "npx grapheway init",
      },
      404,
    );
  },
};
