/**
 * @grapheway/probe — convert any legacy website into an agent-native graph.
 *
 * The "for agents" half of grapheway. Point it at any URL (docs sites,
 * legacy HTML, APIs) and it extracts the site's *knowledge* — title, nav,
 * headings, links, OpenAPI endpoints — into a tagged KnowledgeGraph, with
 * zero site involvement. Serve it locally (agents point their existing
 * MCP/client tooling at localhost) or export it as JSON.
 *
 *   import { probeSite, serveProbed, exportProbed } from "@grapheway/probe";
 *
 *   const result = await probeSite("https://legacy-docs.example");
 *   console.log(result.graph.nodes.length, "nodes");
 *
 *   const server = await serveProbed("https://legacy-docs.example");
 *   // agents connect to http://localhost:4321 — discovery, /graph/v1,
 *   // /agent, MCP, SSE all serve the probed graph.
 *
 *   await exportProbed(result, { outDir: "./graph" });
 */

import { trimTrailingSlashes } from "../core/index.js";
import { buildFromCrawl, type ProbeResult, type ProbeStats } from "./graph.ts";
import { crawlSite, type CrawlOptions } from "./crawler.ts";

export {
  crawlSite,
  parseRobots,
  type CrawlFailure,
  type CrawlOptions,
  type CrawlResult,
  type CrawlStats,
} from "./crawler.ts";
export { buildFromCrawl, summarizeProbe, type ProbeResult, type ProbeStats } from "./graph.ts";
export {
  extractPage,
  extractTitle,
  extractDescription,
  extractHeadings,
  extractLinks,
  markNavLinks,
  htmlToMarkdown,
  slugify,
  type HeadingKnowledge,
  type LinkKnowledge,
  type PageKnowledge,
} from "./html.ts";
export {
  createProbeAgent,
  serveProbed,
  type ProbeAgent,
  type ProbeServeOptions,
  type ProbeServer,
} from "./serve.ts";
export { exportProbed, type ExportOptions } from "./export.ts";

export interface ProbeOptions extends CrawlOptions {
  /**
   * Return the empty result instead of throwing when no page could be
   * fetched. Off by default: a graph with `pages: 0` is a failure, not a
   * snapshot (ADR-001 §6).
   */
  allowEmpty?: boolean;
}

/**
 * The crawl finished but fetched nothing usable. Thrown by `probeSite` so no
 * caller can mistake an empty graph for a successful snapshot.
 */
export class ProbeZeroPagesError extends Error {
  readonly url: string;
  readonly reason: string;
  readonly stats: ProbeStats;

  constructor(url: string, reason: string, stats: ProbeStats) {
    super(`probe fetched no pages from ${url} (${reason})`);
    this.name = "ProbeZeroPagesError";
    this.url = url;
    this.reason = reason;
    this.stats = stats;
  }
}

/** Why a crawl came back empty, in the user's terms. */
function zeroPageReason(result: ProbeResult): string {
  if (result.stats.aborted) return result.stats.abortReason ?? "the crawl was aborted";
  const failure = result.stats.failures?.[0];
  if (failure) return `${failure.reason} at ${failure.url}`;
  if (result.stats.skippedByRobots > 0) {
    return `robots.txt blocked ${result.stats.skippedByRobots} url(s)`;
  }
  return "no reachable page was discovered";
}

/**
 * One-shot: crawl a URL and build its graph + config.
 * Returns everything `serveProbed`/`exportProbed` need. Throws
 * `ProbeZeroPagesError` when nothing was fetched, so a failed probe cannot be
 * exported or served as a snapshot.
 */
export async function probeSite(url: string, options: ProbeOptions = {}): Promise<ProbeResult> {
  const origin = trimTrailingSlashes(url);
  const crawl = await crawlSite(origin, options);
  const result = buildFromCrawl(origin, [...crawl.pages.values()], crawl.openApi, crawl.openApiUrl, crawl.stats);
  if (!options.allowEmpty && result.stats.pages === 0) {
    throw new ProbeZeroPagesError(origin, zeroPageReason(result), result.stats);
  }
  return result;
}
