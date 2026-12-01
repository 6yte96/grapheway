import { afterAll, describe, expect, test } from "bun:test";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { auditUrl } from "../../src/cli/commands.ts";
import { compatHandler } from "../../src/compat/index.ts";
import { createGrapheway, toNodeHandler } from "../../src/web/index.ts";
import type { GraphewayConfig } from "../../src/core/index.ts";

// ── A complete local site around a runtime, so only graph content varies ──

const HOME = `<!doctype html><html><head><title>Fixture Site</title>
<meta name="description" content="A fixture site with complete agent metadata.">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Fixture"}</script>
</head><body><main><h1>Fixture Site</h1>
<p>${"This server-rendered paragraph exists so the audit content check has something real to read. ".repeat(3)}</p>
</main></body></html>`;

const EMPTY_CONFIG: GraphewayConfig = {
  name: "Empty Graph",
  url: "https://fixture.example",
  summary: "A fixture site.",
  capabilities: ["graph"],
};

const CONTENT_CONFIG: GraphewayConfig = {
  name: "Content Graph",
  url: "https://fixture.example",
  tagline: "Fixture content",
  summary: "A fixture site with a real knowledge graph.",
  capabilities: ["graph", "search"],
  sections: [{ title: "Docs", items: [{ title: "Install", url: "/docs/install" }] }],
};

interface LiveSite {
  base: string;
  close: () => Promise<void>;
}

const sites: LiveSite[] = [];

async function startSite(
  config: GraphewayConfig,
  options: { home?: string | null; robots?: string } = {},
): Promise<LiveSite> {
  const agent = createGrapheway(config);
  const compat = compatHandler(config);
  const nodeHandler = toNodeHandler(agent.handler);
  const sockets = new Set<Socket>();
  const home = options.home === undefined ? HOME : options.home;

  const server: Server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (path === "/" && home !== null) {
      res.statusCode = 200;
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.end(home);
      return;
    }
    if (path === "/robots.txt" && options.robots !== undefined) {
      res.statusCode = 200;
      res.setHeader("content-type", "text/plain; charset=utf-8");
      res.end(options.robots);
      return;
    }
    const compatRes = await compat({ path });
    if (compatRes) {
      res.statusCode = compatRes.status;
      for (const [key, value] of Object.entries(compatRes.headers)) res.setHeader(key, value);
      res.setHeader("content-type", compatRes.contentType);
      res.end(compatRes.body);
      return;
    }
    await nodeHandler(req, res);
  });
  server.on("connection", (socket: Socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const site: LiveSite = {
    base: `http://127.0.0.1:${port}`,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
  sites.push(site);
  return site;
}

afterAll(async () => {
  await Promise.all(sites.map((site) => site.close()));
});

function checkWith(result: Awaited<ReturnType<typeof auditUrl>>, needle: string) {
  return result.checks.find((check) => check.label.toLowerCase().includes(needle));
}

// ── BUG-06: audit honesty ────────────────────────────────────────────────

describe("BUG-06 — an empty graph is not an A", () => {
  test("a serve-style runtime with one root node scores below 70 and fails the graph check", async () => {
    const site = await startSite(EMPTY_CONFIG, { home: null });
    const result = await auditUrl(site.base);
    const graphCheck = checkWith(result, "knowledge graph");
    expect(graphCheck?.ok).toBe(false);
    expect(result.score).toBeLessThan(70);
    expect(result.grade).not.toBe("A");
    expect(result.grade).not.toBe("A+");
  });

  test("a complete site with an empty graph cannot grade A or A+", async () => {
    const site = await startSite(EMPTY_CONFIG);
    const result = await auditUrl(site.base);
    const graphCheck = checkWith(result, "knowledge graph");
    expect(graphCheck?.ok).toBe(false);
    expect(graphCheck?.detail).toContain("no content");
    expect(result.score).toBeLessThan(80);
    expect(["A", "A+"]).not.toContain(result.grade);
  });

  test("a complete site with a real graph still scores 100", async () => {
    const site = await startSite(CONTENT_CONFIG);
    const result = await auditUrl(site.base);
    expect(result.checks.filter((check) => !check.ok)).toEqual([]);
    expect(result.score).toBe(100);
    expect(result.grade).toBe("A+");
  });
});

describe("BUG-06 — AI policy is retrieval, not just a name drop", () => {
  test("blocking the retrieval crawlers fails the retrieval check while the policy counts as declared", async () => {
    const blocked: GraphewayConfig = {
      ...CONTENT_CONFIG,
      robots: { extraDisallow: ["OAI-SearchBot", "Claude-User"] },
    };
    const site = await startSite(blocked);
    const result = await auditUrl(site.base);
    expect(checkWith(result, "declared")?.ok).toBe(true);
    expect(checkWith(result, "retrieval")?.ok).toBe(false);
  });

  test("a blanket disallow for * fails retrieval", async () => {
    const site = await startSite(CONTENT_CONFIG, { robots: "User-agent: *\nDisallow: /\n" });
    const result = await auditUrl(site.base);
    expect(checkWith(result, "retrieval")?.ok).toBe(false);
  });
});
