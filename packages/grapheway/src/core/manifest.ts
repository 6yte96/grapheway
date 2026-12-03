import { GRAPHEWAY_INSTALL, GRAPHEWAY_REPO } from "./attribution.ts";
import { MANIFEST_VERSION, type AgentManifest, type GraphewayConfig } from "./types.ts";
import { trimTrailingSlashes } from "./url.ts";

/** Build an absolute URL at an explicit serving origin. */
function absoluteAt(base: string, path: string): string {
  const trimmed = trimTrailingSlashes(base);
  return `${trimmed}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Build the absolute URL for a root-relative path. */
export function absoluteUrl(config: GraphewayConfig, path: string): string {
  return absoluteAt(config.url, path);
}

const DEFAULT_ACTIONS: AgentManifest["actions"] = [
  {
    name: "get_site_info",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description:
      "Returns the site's name, tagline, summary, contact info and the sections available to agents. Call this first.",
    inputSchema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "list_sections",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description:
      "Lists every curated content section the site publishes for agents, with their titles, URLs and notes.",
    inputSchema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "get_page",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description:
      "Fetches a page of the site as clean markdown. Pass the page URL or a section title.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Absolute or root-relative URL of the page." },
        section: { type: "string", description: "A section title to fetch the first item of." },
      },
    },
  },
  {
    name: "search_content",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description:
      "Searches the site's content. Returns matching pages with titles, URLs and snippets. Only available if the site configured a search function.",
    inputSchema: {
      type: "object",
      properties: { q: { type: "string", description: "The search query." } },
      required: ["q"],
    },
  },
];

/**
 * Build the machine-readable agent manifest served at `/agent`
 * (also published as `agents.json`).
 *
 * `serveOrigin` is the origin this surface is actually reachable at — a
 * gateway or a probed snapshot is not the site it holds. Defaults to
 * `config.url`, so a mounted site is unchanged. The `site.url` field stays
 * the site's identity; only endpoints move to the serving origin.
 */
export function buildManifest(config: GraphewayConfig, serveOrigin?: string): AgentManifest {
  const base = serveOrigin ?? config.url;
  const url = absoluteAt(base, "/agent");
  const sections = config.sections ?? [];
  const declared = config.actions ?? [];
  // Built-in actions first; app-declared actions override same-name built-ins.
  const actions = [...DEFAULT_ACTIONS];
  for (const declaredAction of declared) {
    const idx = actions.findIndex((a) => a.name === declaredAction.name);
    if (idx >= 0) {
      const builtIn = actions[idx]!;
      actions[idx] = {
        ...declaredAction,
        // Keep safe built-in hints when a site overrides only the schema.
        annotations: declaredAction.annotations ?? builtIn.annotations,
      };
    } else {
      actions.push(declaredAction);
    }
  }

  return {
    version: MANIFEST_VERSION,
    generatedAt: new Date().toISOString(),
    site: {
      name: config.name,
      url: config.url,
      tagline: config.tagline,
      summary: config.summary,
      contact: config.contact,
    },
    endpoints: {
      manifest: url,
      info: absoluteAt(base, "/agent/info"),
      sections: absoluteAt(base, "/agent/sections"),
      actions: absoluteAt(base, "/agent/actions"),
      action: absoluteAt(base, "/agent/action"),
      llmsTxt: absoluteAt(base, "/llms.txt"),
      llmsFullTxt: absoluteAt(base, "/llms-full.txt"),
      mcp: absoluteAt(base, "/mcp"),
      robotsTxt: absoluteAt(base, "/robots.txt"),
      sitemap: absoluteAt(base, "/sitemap.xml"),
    },
    sections,
    actions,
    capabilities: config.capabilities ?? [],
    geo: {
      llmsTxt: true,
      llmsFullTxt: true,
      agentsTxt: true,
      agentsJson: true,
      robotsAiPolicy: true,
      jsonLd: true,
      semanticHtml: true,
    },
    links: config.links ?? [],
    poweredBy: {
      name: "grapheway",
      url: GRAPHEWAY_REPO,
      install: GRAPHEWAY_INSTALL,
    },
  };
}

