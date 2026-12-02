import { PROJECT_CONFIG } from "@/config";

/**
 * Landing-page copy. Every claim here is verified against the repository at
 * v0.3.0. Do not add invented metrics, adopters or traction.
 */

const version = PROJECT_CONFIG.meta.version.replace(/\s*\(Beta\)$/i, "");

const repo = "https://github.com/6yte96/grapheway";
const packageRoot = `${repo}/tree/main/packages/grapheway`;

export const site = {
  version,
  status: "Public beta",
  license: PROJECT_CONFIG.support.license,
  github: PROJECT_CONFIG.links.github,
  npm: PROJECT_CONFIG.links.npm ?? "https://www.npmjs.com/package/grapheway",
  docs: PROJECT_CONFIG.links.docs,
  hostedDemo:
    "https://grapheway-mcp.usmani3923.workers.dev/mcp?url=https://expressjs.com",
};

export const navLinks = [
  { label: "How it works", href: "#how" },
  { label: "Surface", href: "#surface" },
  { label: "Agents", href: "#agents" },
  { label: "Docs", href: "/docs" },
];

export const hero = {
  titleLead: "Every website,",
  titleAccent: "an open door",
  lede:
    "Grapheway turns any site into a live knowledge graph and MCP server. Agents can search it, read it, and act on it. No scraping, no account, no API key.",
  command: "npx grapheway init",
  commandLabel: "Start here",
  commandHint:
    "Detects your framework, writes one config, and mounts the surface.",
  secondary: { label: "See it work", href: "#how" },
};

export const graph = {
  center: "your.site",
  hubSub: "live graph",
  endpoints: [
    "/.well-known/agent",
    "/graph/v1",
    "/mcp",
    "/agent/actions",
  ],
  content: [
    { label: "docs", type: "page", icon: "page" },
    { label: "pricing", type: "page", icon: "tag" },
    { label: "changelog", type: "page", icon: "list" },
  ],
  surfaces: [
    { label: "discovery", endpoint: "/.well-known/agent", icon: "compass" },
    { label: "graph", endpoint: "/graph/v1", icon: "graph" },
    { label: "mcp", endpoint: "/mcp", icon: "terminal" },
    { label: "actions", endpoint: "/agent/actions", icon: "bolt" },
  ],
  groups: {
    content: "Content",
    surface: "Agent surface",
  },
};

export const clients = {
  kicker: "Works with",
  items: ["Claude", "Cursor", "VS Code", "any MCP client"],
  note: "MCP over streamable HTTP and stdio.",
};

export const console = {
  url: "your.site",
  label: "Agent surface",
  sample: "Sample session",
  graphHead: "Graph / v1",
  graphMeta: "4 graph operations",
  initHead: "Init",
  initMeta: "next.js",
  initAfter: "Then run npx grapheway audit https://your-site.com",
  init: `$ npx grapheway init

  ✓ grapheway.config.ts
  ✓ middleware.ts
  ✓ app/api/grapheway/route.ts

  Next:
    Run your dev server (e.g. \`npm run dev\`)
    Open http://localhost:3000/graph to see the live graph
    Point any MCP client at http://localhost:3000/mcp`,
};

export const shift = {
  kicker: "What changes",
  titleLead: "Scraping guesses.",
  titleAccent: "A graph cites.",
  lede:
    "An assistant that needs an answer still downloads the HTML, strips the markup, guesses what matters, and repeats for every page. Your site already knows its own structure. Grapheway lets it say so.",
  trio: [
    {
      title: "Agents ask.",
      text:
        "No prompt engineering and no scraping. The agent finds your card and asks the graph in its own words.",
      art: "ask",
    },
    {
      title: "The graph answers.",
      text:
        "Typed nodes and edges. The agent walks pages, sections and actions instead of guessing at markup.",
      art: "graph",
    },
    {
      title: "The answer cites.",
      text:
        "The route and the snapshot travel with the answer, so a human can check the source in seconds.",
      art: "cite",
    },
  ],
  cta: { label: "See a real probe", href: "#run" },
  receipt: [
    "The readiness index",
    "30 sites audited",
    "Average 28 out of 100",
    "None scored B",
  ],
  index: {
    label: "Open the index",
    href: "/readiness",
  },
};

export const demo = {
  kicker: "Run it",
  titleLead: "One probe.",
  titleAccent: "A whole agent surface.",
  lede:
    "Real commands, real output. The exact format the CLI writes. Point it at any public site and the same graph, MCP server and actions appear.",
  note: "Probe output from expressjs.com with default settings. Values differ per site.",
  hosted: {
    label: "No install",
    text: "Point any streamable HTTP MCP client at this URL and swap the site.",
    url: site.hostedDemo,
  },
  tabs: [
    {
      id: "probe",
      label: "Probe",
      file: "probe",
      copyLabel: "Copy command",
      copyValue: "npx grapheway probe https://expressjs.com",
      code: `$ npx grapheway probe https://expressjs.com

  Probed Express.js (https://expressjs.com)
    pages:    25
    headings: 521
    edges:    1927  (1361 extracted, 566 inferred)
    api:      12 endpoints (https://expressjs.com/openapi.json)

  Serving "Express.js" as an agent surface:
    discovery    http://localhost:4321/.well-known/agent
    graph        http://localhost:4321/graph/v1
    events       http://localhost:4321/graph/v1/events (realtime SSE)
    MCP          http://localhost:4321/mcp

# That legacy site is now an MCP server. Point Claude Desktop
# or Cursor at localhost:4321/mcp and its docs become tools.`,
    },
    {
      id: "config",
      label: "Config",
      file: "grapheway.config.ts",
      copyLabel: "Copy code",
      code: `import type { GraphewayConfig } from "grapheway";

export const graphewayConfig: GraphewayConfig = {
  name: "Acme Gadgets",
  url: "https://acme.example",
  tagline: "Small devices with an open API",
  summary: "Acme Gadgets sells small devices with an open API.",
  contact: { email: "hello@acme.example", protocol: "email" },
  capabilities: ["search", "mcp"],

  sections: [
    {
      title: "Getting Started",
      items: [
        { title: "Install the SDK", url: "/docs/install" },
        { title: "Quickstart", url: "/docs/quickstart" },
      ],
    },
  ],

  actions: [
    {
      name: "check_device_status",
      description: "Checks the online status of a device by serial.",
      inputSchema: {
        type: "object",
        properties: { serial: { type: "string" } },
        required: ["serial"],
      },
    },
  ],
};`,
    },
    {
      id: "mount",
      label: "Mount",
      file: "server.ts",
      copyLabel: "Copy code",
      code: `import { createServer } from "node:http";
import { createGrapheway, toNodeHandler, injectHead } from "grapheway/web";
import { graphewayConfig } from "./grapheway.config.ts";

const agent = createGrapheway(graphewayConfig, {
  search: (q) => searchYourSite(q),
  getPageMarkdown: (path) => markdownFor(path),
  actions: {
    check_device_status: async (args) =>
      queryDevice(args.serial),
  },
});

const server = createServer(async (req, res) => {
  // 1. Your normal pages, with GEO tags injected into <head>.
  if (isPage(req.url)) {
    res.end(injectHead(renderPage(req.url), graphewayConfig));
    return;
  }
  // 2. Everything else goes to grapheway.
  await toNodeHandler(agent.handler)(req, res);
});

server.listen(3000);`,
    },
    {
      id: "mcp",
      label: "MCP",
      file: "tools/list",
      copyLabel: "Copy code",
      code: `curl -X POST https://acme.example/mcp \\
  -H 'content-type: application/json' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

// Claude Desktop, Cursor, VS Code: paste this into your
// MCP client config and the site becomes native tools:
{
  "mcpServers": {
    "grapheway": { "url": "http://localhost:4321/mcp" }
  }
}

// tools you get:  graph_node, graph_neighbors
//                graph_search, graph_path
//                your actions (check_device_status, ...)
//
// No hosting? Run the stdio server instead:
//   npx grapheway mcp --probe https://expressjs.com`,
    },
  ],
};

export const surface = {
  kicker: "The surface",
  titleLead: "Everything an agent needs,",
  titleAccent: "already on your site.",
  lede:
    "Six subpath exports, one package. The core is pure TypeScript and the runtime is four fields in, four fields out. Mount only what you need.",
  modules: [
    {
      n: "01",
      name: "Graph",
      description:
        "Pages and sections become typed nodes. Links become edges with provenance. Agents call node, neighbors, search and path instead of scraping HTML.",
      path: "src/core/graph.ts",
      href: `${packageRoot}/src/core/graph.ts`,
      tag: "4 graph operations",
    },
    {
      n: "02",
      name: "MCP",
      description:
        "An MCP server over streamable HTTP, aligned to the spec. Claude, Cursor, VS Code and any MCP client get the graph and your actions as native tools.",
      path: "src/web/mcp.ts",
      href: `${packageRoot}/src/web/mcp.ts`,
      tag: "7 methods",
    },
    {
      n: "03",
      name: "Probe",
      description:
        "Point it at any public URL. It crawls only within the site's own origin, respects robots.txt, extracts nav, headings, links and OpenAPI, then serves or exports the graph.",
      path: "src/probe/",
      href: `${packageRoot}/src/probe`,
      tag: "25 pages from Express.js",
    },
    {
      n: "04",
      name: "Actions",
      description:
        "Expose what your site can already do as callable tools over HTTP and MCP. One implementation, both surfaces.",
      path: "src/web/actions.ts",
      href: `${packageRoot}/src/web/actions.ts`,
      tag: "HTTP + MCP",
    },
    {
      n: "05",
      name: "Discovery",
      description:
        "An agent card in the A2A style at a path every agent already knows tells any agent what you offer, how, and where. Discovery is a URL, not a partnership.",
      path: "src/core/manifest.ts",
      href: `${packageRoot}/src/core/manifest.ts`,
      tag: "One URL",
    },
    {
      n: "06",
      name: "Runtime",
      description:
        "Pure TypeScript with zero dependencies. Node, Bun, Deno and edge runtimes. Express, Hono, Next.js, node:http or a static host.",
      path: "src/web/adapters.ts",
      href: `${packageRoot}/src/web/adapters.ts`,
      tag: "0 runtime deps",
    },
  ],
  stats: [
    { value: "0", label: "Runtime dependencies" },
    { value: "170", label: "Passing tests" },
    { value: "14", label: "Agent routes" },
    { value: "6", label: "Subpath exports" },
  ],
  verified: `Verified against packages/grapheway at ${version}.`,
  probe:
    "A default probe of expressjs.com returned 25 pages, 521 headings, 1,927 edges and 12 OpenAPI endpoints.",
  reference:
    "https://github.com/6yte96/grapheway/blob/main/docs/technical-reference.md",
};

export const agents = {
  kicker: "For agents",
  titleLead: "Or hand it",
  titleAccent: "to your agent.",
  lede:
    "Open your project in Claude Code, Cursor, Codex or any coding agent. Paste one prompt. It inspects the framework, mounts the surface, verifies the endpoints and reports back.",
  steps: [
    "Inspect the framework and the project layout.",
    "Run init, mount the surface, start the app.",
    "Verify discovery, graph and MCP, then run the audit.",
  ],
  note:
    "Use this with any coding agent. It works with the environment and conventions already in your project.",
  prompt: PROJECT_CONFIG.agentSetup.prompt,
  cta: "Open the full setup guide",
  hosted: {
    label: "Hosted demo",
    text: "No install. Point any MCP client at this URL.",
    url: site.hostedDemo,
  },
};

export const close = {
  kicker: "Start here",
  title: "Open the door.",
  lede: "One command. No account. No API key. Your site stays yours.",
  command: "npx grapheway init",
  links: [
    { label: "Star on GitHub", href: site.github, external: true },
    { label: "Read the docs", href: "/docs", external: false },
    { label: "Hosted demo", href: site.hostedDemo, external: true },
  ],
};

export const footer = {
  tagline: "The open door for AI agents.",
  columns: [
    {
      title: "Product",
      links: [
        { label: "How it works", href: "#how" },
        { label: "Surface", href: "#surface" },
        { label: "Agent setup", href: "/setup" },
        { label: "Docs", href: "/docs" },
      ],
    },
    {
      title: "Project",
      links: [
        { label: "GitHub", href: repo, external: true },
        { label: "npm", href: site.npm, external: true },
        { label: "Changelog", href: `${repo}/blob/main/CHANGELOG.md`, external: true },
        { label: "White paper", href: `${repo}/blob/main/docs/whitepaper.md`, external: true },
      ],
    },
    {
      title: "Index",
      links: [
        { label: "Live index", href: "/adopters" },
        { label: "Readiness", href: "/readiness" },
        { label: "Releases", href: "/releases" },
        { label: "Writing", href: "/blog" },
      ],
    },
  ],
};
