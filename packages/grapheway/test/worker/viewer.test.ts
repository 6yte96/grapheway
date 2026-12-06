import { describe, expect, test } from "bun:test";
import {
  createHostedDemo,
  createMemoryStore,
  type DemoAdapter,
  type DemoBudget,
} from "../../../../deploy/demo-core/src/index.ts";
import { buildViewerHtml } from "../../src/web/viewer.ts";

// ── The human graph viewer on the hosted demo ──
//
// `/graph?url=<site>` serves one self-contained HTML page backed by the same
// budgeted, cached crawl the machine routes use. These tests pin the contract:
// validation before any fetch, 503 on an exhausted budget, zero recrawls for a
// cached target, the graph/node data endpoints, and a host-neutral bundle.

const START = Date.UTC(2026, 11, 3, 12, 0, 0);

function request(path: string, init: RequestInit = {}): Request {
  return new Request(`https://demo.example${path}`, init);
}

function htmlPage(title: string, links: string[] = []): string {
  return [
    "<!doctype html><html><head>",
    `<title>${title}</title>`,
    `<meta name="description" content="${title} page">`,
    "</head><body>",
    `<h1>${title}</h1>`,
    ...links.map((href) => `<a href="${href}">${href}</a>`),
    "</body></html>",
  ].join("");
}

type FakeSite = (url: URL, init?: RequestInit) => Response | Promise<Response>;

/** A tiny multi-host site; the target hostname does not change the response. */
function site(pageCount = 4): FakeSite {
  return async (url) => {
    const path = url.pathname;
    if (path === "/robots.txt") return new Response("User-agent: *\nAllow: /\n", { status: 200 });
    if (path === "/") {
      return new Response(htmlPage("Home", Array.from({ length: pageCount }, (_, i) => `/p${i + 1}`)), {
        headers: { "content-type": "text/html" },
      });
    }
    const page = /^\/p(\d+)$/.exec(path);
    if (page && Number(page[1]) >= 1 && Number(page[1]) <= pageCount) {
      return new Response(htmlPage(`Page ${page[1]}`, ["/"]), {
        headers: { "content-type": "text/html" },
      });
    }
    return new Response("", { status: 404 });
  };
}

function stubFetch(handler: FakeSite) {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push(href);
    return handler(new URL(href), init);
  }) as typeof fetch;
  return {
    calls,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

function pageRequests(calls: string[]): string[] {
  return calls.filter((href) => {
    const path = new URL(href).pathname;
    return path === "/" || /^\/p\d+$/.test(path);
  });
}

function makeDemo(budget: DemoBudget = {}, adapter: Partial<DemoAdapter> = {}) {
  let now = START;
  const demo = createHostedDemo({
    name: "test-host",
    origin: "https://demo.example",
    clientIp: (req) => req.headers.get("x-test-ip") ?? "203.0.113.1",
    clock: () => now,
    store: createMemoryStore(),
    budget,
    ...adapter,
  });
  return {
    demo,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("/graph — the human viewer", () => {
  test("returns self-contained HTML for a public target", async () => {
    const stub = stubFetch(site());
    try {
      const { demo } = makeDemo();
      const res = await demo.fetch(request("/graph?url=https://site.example"));
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      const body = await res.text();

      // The page is the existing observatory, not a new engine.
      expect(body).toContain("Graph Observatory");
      expect(body).toContain('id="q"');
      expect(body).toContain("Open MCP");
      // The injected config carries the target and every data call appends it.
      expect(body).toContain("https://site.example");
      expect(body).toContain('"target":"https://site.example"');
      expect(body).toContain("/graph/v1/graph");
      expect(body).toContain('"mcp":"https://demo.example/mcp?url=https%3A%2F%2Fsite.example"');
      expect(body).toContain('"events":false');
      // One crawl produced the snapshot the page will read (root + 4 pages).
      expect(pageRequests(stub.calls).length).toBe(5);
    } finally {
      stub.restore();
    }
  });

  test("rejects loopback, private and invalid targets before any fetch", async () => {
    const stub = stubFetch(site());
    try {
      const { demo } = makeDemo();
      const unsafe = [
        "",
        "not a url",
        "file:///etc/passwd",
        "javascript:alert(1)",
        "http://127.0.0.1/",
        "http://localhost/",
        "http://10.0.0.5/",
        "http://192.168.1.1/",
        "http://[::1]/",
        "http://169.254.169.254/latest/meta-data",
        // BUG-23: a fully-qualified trailing dot must not bypass the guard.
        "http://localhost./",
        "http://localhost..",
        "http://localhost.:4599/",
        "http://metadata.google.internal./",
        "http://metadata.google./",
        "http://app.local./",
        "http://service.internal./",
      ];
      for (const target of unsafe) {
        const res = await demo.fetch(request(`/graph?url=${encodeURIComponent(target)}`));
        expect(res.status, target || "(empty)").toBe(400);
      }
      expect(stub.calls.length).toBe(0);
    } finally {
      stub.restore();
    }
  });

  test("returns 503 with retry-after when the crawl budget is exhausted", async () => {
    const stub = stubFetch(site());
    try {
      const { demo } = makeDemo({ dailyCrawls: 1 });
      const first = await demo.fetch(request("/graph/v1?url=https://a.example"));
      expect(first.status).toBe(200);

      const blocked = await demo.fetch(request("/graph?url=https://b.example"));
      expect(blocked.status).toBe(503);
      expect(blocked.headers.get("retry-after")).toMatch(/^\d+$/);
      expect(pageRequests(stub.calls).some((href) => href.includes("b.example"))).toBe(false);
    } finally {
      stub.restore();
    }
  });

  test("a cached target view triggers zero new crawls", async () => {
    const stub = stubFetch(site());
    try {
      const { demo } = makeDemo();
      const url = "https://site.example";

      const first = await demo.fetch(request(`/graph?url=${url}`));
      expect(first.status).toBe(200);
      const afterFirst = stub.calls.length;

      const second = await demo.fetch(request(`/graph?url=${url}`));
      expect(second.status).toBe(200);
      const graph = await demo.fetch(request(`/graph/v1/graph?url=${url}`));
      expect(graph.status).toBe(200);
      const data = (await graph.json()) as { nodes: Array<{ id: string }> };
      const node = await demo.fetch(
        request(`/graph/v1/node?url=${url}&id=${encodeURIComponent(data.nodes[0]!.id)}`),
      );
      expect(node.status).toBe(200);

      expect(stub.calls.length).toBe(afterFirst);
      expect(stub.calls.filter((href) => new URL(href).hostname === "site.example").length).toBe(
        afterFirst,
      );
    } finally {
      stub.restore();
    }
  });

  test("equivalent spellings of one target reuse the snapshot (BUG-22)", async () => {
    const stub = stubFetch(site());
    try {
      const { demo } = makeDemo();
      const first = await demo.fetch(request("/graph/v1/graph?url=https://site.example"));
      expect(first.status).toBe(200);
      const firstBody = (await first.json()) as { nodes: Array<{ id: string }> };
      const baseline = pageRequests(stub.calls).length;
      expect(firstBody.nodes.some((node) => node.id === "https://site.example")).toBe(true);

      const variants = [
        "https://SITE.example",
        "https://site.example:443",
        "https://site.example/#x",
        "https://site.example/./",
        "https://site.example/a/../",
        "https://site.example/%2E/",
        // BUG-31: WHATWG keeps a trailing dot and an empty query in href.
        "https://site.example.",
        "https://site.example?",
        "https://site.example/?",
      ];
      for (const variant of variants) {
        const res = await demo.fetch(
          request(`/graph/v1/graph?url=${encodeURIComponent(variant)}`),
        );
        expect(res.status, variant).toBe(200);
        const body = (await res.json()) as { nodes: Array<{ id: string }> };
        expect(body.nodes.some((node) => node.id === "https://site.example"), variant).toBe(true);
      }

      // No respelling crawled: every variant read the one canonical snapshot.
      expect(pageRequests(stub.calls).length).toBe(baseline);

      // A different query is a different resource and still crawls.
      const other = await demo.fetch(
        request(`/graph/v1/graph?url=${encodeURIComponent("https://site.example/?a=1")}`),
      );
      expect(other.status).toBe(200);
      expect(pageRequests(stub.calls).length).toBeGreaterThan(baseline);
    } finally {
      stub.restore();
    }
  });

  test("resolveHost receives the normalized name, and a trailing-dot literal is not resolved (BUG-23)", async () => {
    const stub = stubFetch(site());
    const seen: string[] = [];
    try {
      const { demo } = makeDemo({}, {
        resolveHost: async (hostname) => {
          seen.push(hostname);
          return ["93.184.216.34"];
        },
      });
      const res = await demo.fetch(
        request(`/graph/v1/graph?url=${encodeURIComponent("https://site.example.")}`),
      );
      expect(res.status).toBe(200);
      expect(seen).toEqual(["site.example"]);

      const blocked = await demo.fetch(
        request(`/graph/v1/graph?url=${encodeURIComponent("http://localhost./")}`),
      );
      expect(blocked.status).toBe(400);
      expect(seen).toEqual(["site.example"]);
    } finally {
      stub.restore();
    }
  });
});

describe("/graph data endpoints", () => {
  test("the graph dump and node detail use the same target and cache", async () => {
    const stub = stubFetch(site());
    try {
      const { demo } = makeDemo();
      const url = "https://site.example";

      const graphRes = await demo.fetch(request(`/graph/v1/graph?url=${url}`));
      expect(graphRes.status).toBe(200);
      const graph = (await graphRes.json()) as {
        version: number;
        nodes: Array<{ id: string; type: string; label?: string }>;
        edges: Array<{ id: string; source: string; target: string }>;
      };
      expect(typeof graph.version).toBe("number");
      expect(graph.nodes.length).toBeGreaterThan(1);
      expect(graph.edges.length).toBeGreaterThan(0);
      expect(graph.nodes.some((n) => n.id === url)).toBe(true);

      const id = graph.nodes.find((n) => n.id !== url)!.id;
      const nodeRes = await demo.fetch(
        request(`/graph/v1/node?url=${url}&id=${encodeURIComponent(id)}`),
      );
      expect(nodeRes.status).toBe(200);
      const node = (await nodeRes.json()) as { id: string; props?: unknown };
      expect(node.id).toBe(id);

      const missing = await demo.fetch(
        request(`/graph/v1/node?url=${url}&id=${encodeURIComponent("https://nope.example/x")}`),
      );
      expect(missing.status).toBe(404);

      // Search, edges and site info back the viewer's controls.
      const search = await demo.fetch(
        request(`/graph/v1/search?url=${url}&q=Page&limit=8`),
      );
      expect(search.status).toBe(200);
      const searchBody = (await search.json()) as { results: unknown[] };
      expect(searchBody.results.length).toBeGreaterThan(0);

      const edges = await demo.fetch(
        request(`/graph/v1/edges?url=${url}&id=${encodeURIComponent(id)}&direction=both`),
      );
      expect(edges.status).toBe(200);
      const edgeBody = (await edges.json()) as { nodes: unknown[]; edges: unknown[] };
      expect(Array.isArray(edgeBody.nodes)).toBe(true);
      expect(Array.isArray(edgeBody.edges)).toBe(true);

      const info = await demo.fetch(request(`/agent/info?url=${url}`));
      expect(info.status).toBe(200);
      expect(((await info.json()) as { url: string }).url).toBe(url);
    } finally {
      stub.restore();
    }
  });

  test("an unsafe target is rejected before the data endpoints fetch", async () => {
    const stub = stubFetch(site());
    try {
      const { demo } = makeDemo();
      for (const path of [
        "/graph/v1/graph?url=http://127.0.0.1",
        "/graph/v1/search?url=http://localhost&q=x",
        "/graph/v1/edges?url=http://10.0.0.5&id=x",
        "/graph/v1/path?url=file:///etc/passwd&from=a&to=b",
        "/agent/info?url=javascript:alert(1)",
        "/graph/v1/graph?url=http://localhost./",
        "/graph/v1/search?url=http://metadata.google.internal./&q=x",
        "/agent/info?url=http://service.internal./",
      ]) {
        const res = await demo.fetch(request(path));
        expect(res.status, path).toBe(400);
      }
      expect(stub.calls.length).toBe(0);
    } finally {
      stub.restore();
    }
  });
});

describe("viewer HTML is safe and host-neutral", () => {
  test("config is injected as JSON, never as markup", () => {
    const html = buildViewerHtml({
      target: 'https://x.example/"><script>alert(1)</script>',
      mcp: "https://demo.example/mcp?url=<x>",
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("\\u003cscript>");
    expect(html).not.toContain("${");
  });

  test("the browser bundle carries the viewer and no host globals", async () => {
    const result = await Bun.build({
      entrypoints: [new URL("../../../../deploy/demo-core/src/index.ts", import.meta.url).pathname],
      target: "browser",
      write: false,
      minify: false,
    } as any);
    expect(result.success).toBe(true);
    const output = await result.outputs[0]!.text();

    // The viewer survives the same bundle the Worker deploys.
    expect(output).toContain("Graph Observatory");
    expect(output).toContain("Open MCP");

    // Only Web standards: no node builtin specifier, no Node process, no
    // Cloudflare request header. (`node:` may appear as an object key in the
    // graph engine; the specifier form is what must not.)
    expect(output).not.toMatch(/(?:from|require\s*\(|import\s*\()\s*["']node:/);
    expect(output).not.toMatch(/\bprocess\.(?:env|argv|platform|cwd|exit)\b/);
    expect(output).not.toMatch(/\bcf-[a-z]/i);
  });
});
