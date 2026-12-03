import { describe, expect, test } from "bun:test";
import { createGrapheway } from "../../src/web/index.ts";
import type { GraphewayConfig } from "../../src/core/index.ts";

// ── BUG-05: a gateway/probe surface advertises itself, not the site ───────

const config: GraphewayConfig = {
  name: "Acme Docs",
  url: "https://acme.example",
  summary: "Acme docs.",
  sections: [{ title: "Docs", items: [{ title: "Install", url: "/install" }] }],
};

type Agent = ReturnType<typeof createGrapheway>;

async function get(agent: Agent, path: string, method = "GET", headers: Record<string, string> = {}) {
  return agent.handler({ url: path, method, headers });
}

function bodyOf(res: Awaited<ReturnType<Agent["handler"]>>): any {
  return JSON.parse(res.body);
}

describe("BUG-05 — serving origin", () => {
  test("discovery and manifest use serveOrigin when set, identity stays the site", async () => {
    const agent = createGrapheway(config, { serveOrigin: "http://localhost:7777" });

    const discovery = bodyOf(await get(agent, "/.well-known/agent"));
    expect(discovery.endpoints.manifest).toBe("http://localhost:7777/agent");
    expect(discovery.endpoints.graph).toBe("http://localhost:7777/graph/v1");
    expect(discovery.endpoints.mcp).toBe("http://localhost:7777/mcp");
    expect(discovery.url).toBe("https://acme.example");

    const manifest = bodyOf(await get(agent, "/agent"));
    expect(manifest.endpoints.manifest).toBe("http://localhost:7777/agent");
    expect(manifest.endpoints.mcp).toBe("http://localhost:7777/mcp");
    expect(manifest.site.url).toBe("https://acme.example");
  });

  test("the SSE endpoint event uses serveOrigin, not the Host header", async () => {
    const agent = createGrapheway(config, { serveOrigin: "http://localhost:7777" });
    const res = await get(agent, "/mcp", "GET", { host: "evil.example" });
    expect(res.status).toBe(200);
    expect(res.body).toContain("http://localhost:7777/mcp");
    expect(res.body).not.toContain("evil.example");
  });

  test("without serveOrigin the endpoints stay on config.url", async () => {
    const agent = createGrapheway(config);
    const discovery = bodyOf(await get(agent, "/.well-known/agent"));
    expect(discovery.endpoints.manifest).toBe("https://acme.example/agent");
    const manifest = bodyOf(await get(agent, "/agent"));
    expect(manifest.endpoints.manifest).toBe("https://acme.example/agent");
  });

  test("setServeOrigin updates discovery and manifest after creation", async () => {
    const agent = createGrapheway(config);
    agent.setServeOrigin("http://localhost:8888");
    const discovery = bodyOf(await get(agent, "/.well-known/agent"));
    expect(discovery.endpoints.manifest).toBe("http://localhost:8888/agent");
    const manifest = bodyOf(await get(agent, "/agent"));
    expect(manifest.endpoints.manifest).toBe("http://localhost:8888/agent");
  });
});
