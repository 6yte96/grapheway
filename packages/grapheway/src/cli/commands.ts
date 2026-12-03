/**
 * The three CLI commands: `generate`, `audit`, `serve`.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import {
  GRAPHEWAY_INDEX,
  GRAPHEWAY_REPO,
  type GraphewayConfig,
  type AuditResult,
  trimTrailingSlashes,
} from "../core/index.js";
import { compatHandler, generateAll } from "../compat/index.js";
import { analyzeRobotsPolicy } from "../compat/robots.js";
import { stripHtmlTags } from "../web/html.js";
import { createGrapheway, toNodeHandler } from "../web/index.js";
import { exportProbed, probeSite, serveProbed, summarizeProbe } from "../probe/index.js";
import { loadConfig } from "./load-config.ts";

/**
 * `grapheway generate [--config path] [--out dir]` — legacy static files
 * (llms.txt, agents.txt, agents.json, robots.txt, sitemap.xml) via compat.
 */
export async function generate(config: GraphewayConfig, outDir: string): Promise<string[]> {
  const files = generateAll(config);

  const out = resolve(outDir);
  await mkdir(out, { recursive: true });
  const written: string[] = [];
  for (const [name, content] of Object.entries(files)) {
    const target = join(out, name);
    await writeFile(target, content, "utf-8");
    written.push(target);
  }
  return written;
}

interface LiveCheck {
  label: string;
  ok: boolean;
  detail?: string;
  weight: number;
}

/**
 * A surface with no graph content cannot be graded A or B. The readiness
 * claim is exactly what the missing graph falsifies, so the score is capped
 * at the C ceiling (69) even when every other check passes.
 */
const GRAPH_CONTENT_SCORE_CAP = 69;

interface FetchTextResult {
  status: number;
  text: string;
  headers?: Headers;
}

/**
 * Is there a graph with content? Requires either two page nodes joined by an
 * edge, or a manifest section with at least one item. One root node is a
 * placeholder, not a knowledge graph.
 */
function inspectGraphContent(
  summary: FetchTextResult,
  detail: FetchTextResult,
  manifest: FetchTextResult,
): { ok: boolean; detail: string } {
  if (summary.status !== 200) {
    return { ok: false, detail: summary.status === 0 ? "unreachable" : `HTTP ${summary.status}` };
  }

  let parsed: { nodes?: unknown; edges?: unknown };
  try {
    parsed = JSON.parse(detail.text) as { nodes?: unknown; edges?: unknown };
  } catch {
    const reason =
      detail.status === 0 ? "unreachable" : detail.status === 200 ? "graph JSON is unreadable" : `HTTP ${detail.status}`;
    return { ok: false, detail: reason };
  }

  const nodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
  const edges = Array.isArray(parsed.edges) ? parsed.edges : [];
  const pageIds = new Set<string>();
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    const { id, type } = node as { id?: unknown; type?: unknown };
    if (type === "page" && typeof id === "string") pageIds.add(id);
  }
  let linkedPages = false;
  for (const edge of edges) {
    if (!edge || typeof edge !== "object") continue;
    const { source, target } = edge as { source?: unknown; target?: unknown };
    if (typeof source === "string" && typeof target === "string" && source !== target) {
      if (pageIds.has(source) && pageIds.has(target)) {
        linkedPages = true;
        break;
      }
    }
  }

  let sectionItems = 0;
  try {
    const body = JSON.parse(manifest.text) as { sections?: unknown };
    for (const section of Array.isArray(body.sections) ? body.sections : []) {
      if (!section || typeof section !== "object") continue;
      const items = (section as { items?: unknown }).items;
      if (Array.isArray(items)) sectionItems += items.length;
    }
  } catch {
    // The manifest has its own check; graph content does not depend on it.
  }

  if ((pageIds.size >= 2 && linkedPages) || sectionItems >= 1) {
    return { ok: true, detail: "HTTP 200" };
  }
  return { ok: false, detail: "graph has no content" };
}

/**
 * `grapheway audit <url>` — live agent-readiness audit (GEO score).
 * Checks the *deployed* site, not your local config.
 */
export async function auditUrl(url: string): Promise<AuditResult> {
  const origin = trimTrailingSlashes(url);
  const checks: LiveCheck[] = [];
  const add = (label: string, ok: boolean, detail?: string, weight = 10) =>
    checks.push({ label, ok, detail, weight });

  const fetchText = async (path: string) => {
    try {
      const res = await fetch(origin + path, {
        redirect: "follow",
        headers: { "user-agent": "grapheway-audit/0.2.5 (+https://github.com/6yte96/grapheway)" },
        signal: AbortSignal.timeout(12_000),
      });
      return { status: res.status, text: await res.text(), headers: res.headers };
    } catch {
      return { status: 0, text: "", headers: undefined };
    }
  };

  // 1. Discovery + graph (the runtime surface)
  const discovery = await fetchText("/.well-known/agent");
  const discoveryOk = discovery.status === 200 && discovery.text.includes('"protocol"');
  add(
    "discovery (.well-known/agent)",
    discoveryOk,
    discovery.status === 0 ? "unreachable" : `HTTP ${discovery.status}`,
    14,
  );
  const graph = await fetchText("/graph/v1");
  const graphDetail = await fetchText("/graph/v1/graph");
  const agentEndpoint = await fetchText("/agent");
  const graphContent = inspectGraphContent(graph, graphDetail, agentEndpoint);
  add("knowledge graph (/graph/v1)", graphContent.ok, graphContent.detail, 12);

  // 2. robots.txt + AI policy: declared is not the same as retrieval allowed.
  const robots = await fetchText("/robots.txt");
  add(
    "robots.txt exists",
    robots.status === 200,
    robots.status === 0 ? "unreachable" : `HTTP ${robots.status}`,
    10,
  );
  const policy = robots.status === 200 ? analyzeRobotsPolicy(robots.text) : undefined;
  add(
    "AI crawler policy declared",
    policy?.declared ?? false,
    !policy ? "robots.txt unavailable" : policy.declared ? undefined : "no AI crawler named",
    3,
  );
  add(
    "AI retrieval allowed (OAI-SearchBot/Claude-User)",
    policy?.retrievalAllowed ?? false,
    !policy
      ? "robots.txt unavailable"
      : policy.trainingBlocked
        ? `training blocked: ${policy.blockedTraining.join(", ")}`
        : "training crawlers allowed",
    3,
  );

  // 3. llms.txt (compat)
  const llms = await fetchText("/llms.txt");
  add(
    "llms.txt exists (compat)",
    llms.status === 200,
    llms.status === 0 ? "unreachable" : `HTTP ${llms.status}`,
    8,
  );
  add(
    "llms.txt well-formed (H1 + sections)",
    llms.status === 200 && /^#\s/m.test(llms.text) && /^##\s/m.test(llms.text),
    undefined,
    6,
  );

  // 4. agents.json / agent manifest
  const agentsJson = await fetchText("/agents.json");
  const agentsOk = agentsJson.status === 200 && agentsJson.text.trim().startsWith("{");
  add("agents.json manifest exists (compat)", agentsOk, undefined, 6);
  const agentApiOk = agentEndpoint.status === 200 && agentEndpoint.text.includes('"actions"');
  add(
    "/agent API (info + actions)",
    agentApiOk,
    agentEndpoint.status === 0 ? "unreachable" : `HTTP ${agentEndpoint.status}`,
    8,
  );

  // 5. MCP endpoint
  add("open MCP endpoint (/mcp)", (await fetchText("/mcp")).status === 200, undefined, 10);

  // 6. Homepage semantics
  const home = await fetchText("/");
  add("homepage reachable", home.status === 200, home.status === 0 ? "unreachable" : `HTTP ${home.status}`, 6);
  const html = home.text.toLowerCase();
  add(
    "meta description present",
    home.status === 200 && /<meta[^>]+name=["']description["']/i.test(home.text),
    undefined,
    4,
  );
  add(
    "structured data (JSON-LD) present",
    home.status === 200 && /application\/ld\+json/.test(html),
    undefined,
    6,
  );
  add(
    "semantic HTML: single H1",
    home.status === 200 && (html.match(/<h1[\s>]/g) ?? []).length === 1,
    undefined,
    2,
  );
  add(
    "server-rendered content (no blank body)",
    home.status === 200 && stripHtmlTags(home.text).trim().length > 100,
    undefined,
    2,
  );

  // 7. sitemap
  add("sitemap.xml exists (compat)", (await fetchText("/sitemap.xml")).status === 200, undefined, 0);

  const totalWeight = checks.reduce((s, c) => s + c.weight, 0) || 1;
  const earned = checks.filter((c) => c.ok).reduce((s, c) => s + c.weight, 0);
  let score = Math.round((earned / totalWeight) * 100);
  if (!graphContent.ok) score = Math.min(score, GRAPH_CONTENT_SCORE_CAP);
  const grade: AuditResult["grade"] =
    score >= 90 ? "A+" : score >= 80 ? "A" : score >= 70 ? "B" : score >= 60 ? "C" : score >= 50 ? "D" : "F";
  const failed = checks.filter((c) => !c.ok);

  return {
    url: origin,
    score,
    grade,
    checks: checks.map((c) => ({ id: c.label, label: c.label, ok: c.ok, detail: c.detail, weight: c.weight })),
    summary:
      failed.length === 0
        ? "Fully agent-ready. Agents can discover, read and act on this site."
        : `${failed.length} issue${failed.length > 1 ? "s" : ""} found: ${failed
            .map((c) => c.label)
            .join(", ")}.`,
  };
}

/**
 * `grapheway probe <url> [--port n] [--out dir] [--depth n] [--max-pages n]`
 * — convert any legacy website into an agent-native graph. Crawls the site,
 * builds a tagged knowledge graph from its content (nav, headings, links,
 * OpenAPI endpoints), then serves it locally as the full agent surface —
 * discovery, /graph/v1, /agent, MCP — for agents to use, and/or exports it.
 */
export interface ProbeFlags {
  url: string;
  port?: number;
  outDir?: string;
  depth?: number;
  maxPages?: number;
  noServe?: boolean;
}

export async function probe(flags: ProbeFlags): Promise<void> {
  const { url, port, outDir, depth, maxPages, noServe } = flags;
  const result = await probeSite(url, { maxDepth: depth, maxPages });
  console.log("\n" + summarizeProbe(result) + "\n");

  if (outDir) {
    const files = await exportProbed(result, { outDir });
    for (const f of files) console.log(`  ✓ ${f}`);
    console.log("");
  }

  if (noServe) return;

  const server = await serveProbed(url, { result, port });
  const p = server.port;
  console.log(`Serving "${result.config.name}" as an agent surface:`);
  console.log(`  discovery    http://localhost:${p}/.well-known/agent`);
  console.log(`  graph        http://localhost:${p}/graph/v1`);
  console.log(`  viewer       http://localhost:${p}/graph (interactive)`);
  console.log(`  events       http://localhost:${p}/graph/v1/events (realtime SSE)`);
  console.log(`  manifest     http://localhost:${p}/agent`);
  console.log(`  MCP          http://localhost:${p}/mcp`);
  console.log(`  point agents at http://localhost:${p} (grapheway mcp-config, GraphewayClient, SKILL.md)`);
  console.log(`\n  ★ Star grapheway: ${GRAPHEWAY_REPO}`);
  console.log(`  ◇ Add this site to the live index: ${GRAPHEWAY_INDEX}\n`);
  await new Promise<void>(() => {}); // keep serving
}

/**
 * `grapheway serve --config path [--port n]` — serve the runtime agent
 * surface (discovery, graph, /agent, /mcp) plus the optional compat files.
 */
export async function serve(config: GraphewayConfig, port: number): Promise<void> {
  const compat = compatHandler(config);
  const agent = createGrapheway(config);

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    const compatRes = await compat({ path });
    if (compatRes) {
      res.statusCode = compatRes.status;
      for (const [k, v] of Object.entries(compatRes.headers)) res.setHeader(k, v);
      res.setHeader("content-type", compatRes.contentType);
      res.end(compatRes.body);
      return;
    }
    await toNodeHandler(agent.handler)(req, res);
  });

  server.listen(port, () => {
    console.log(`grapheway serving for "${config.name}"`);
    console.log(`  discovery    http://localhost:${port}/.well-known/agent`);
    console.log(`  graph        http://localhost:${port}/graph/v1`);
    console.log(`  manifest     http://localhost:${port}/agent`);
    console.log(`  MCP          http://localhost:${port}/mcp`);
    console.log(`  compat       http://localhost:${port}/llms.txt (robots.txt, sitemap.xml, …)`);
    console.log(`\n  ★ Star grapheway: ${GRAPHEWAY_REPO}`);
    console.log(`  ◇ Add this site to the live index: ${GRAPHEWAY_INDEX}\n`);
  });
}

/** Shared arg parsing for `generate`/`serve`. */
export function parseFlags(args: string[]): { configPath: string; outDir?: string; port?: number } {
  let configPath = "grapheway.config.ts";
  let outDir: string | undefined;
  let port: number | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? "";
    if (a === "--config" || a === "-c") configPath = args[++i] ?? configPath;
    else if (a === "--out" || a === "-o") outDir = args[++i] ?? "public";
    else if (a === "--port" || a === "-p") port = Number(args[++i] ?? 3000);
  }
  return { configPath, outDir, port };
}

/** Parse a positive integer flag value; returns undefined when absent or junk. */
export function positiveInt(raw: string | undefined, fallback: number): number | undefined {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
}

/**
 * Parse a port. Unlike other positive-int flags, 0 is valid: it asks the OS
 * for an ephemeral port, and the serving layers print the real one.
 */
export function portInt(raw: string | undefined, fallback: number): number | undefined {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 65_535 ? Math.floor(n) : undefined;
}

/** Parse `probe` flags: <url> [--port n] [--out dir] [--depth n] [--max-pages n] [--no-serve]. */
export function parseProbeFlags(args: string[]): ProbeFlags {
  let url = "";
  let port: number | undefined;
  let outDir: string | undefined;
  let depth: number | undefined;
  let maxPages: number | undefined;
  let noServe = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? "";
    if (a === "--port" || a === "-p") port = portInt(args[++i], 4321) ?? 4321;
    else if (a === "--out" || a === "-o") outDir = args[++i];
    else if (a === "--depth" || a === "-d") depth = positiveInt(args[++i], 3);
    else if (a === "--max-pages" || a === "-m") maxPages = positiveInt(args[++i], 50);
    else if (a === "--no-serve") noServe = true;
    else if (!url && !a.startsWith("-")) url = a;
  }
  if (!url) {
    throw new Error("probe requires a URL, e.g. grapheway probe https://docs.example.com");
  }
  return { url, port, outDir, depth, maxPages, noServe };
}
