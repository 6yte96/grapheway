import { describe, expect, test } from "bun:test";
import {
  createHostedDemo,
  dayWindow,
  isSafeUrl,
  type DemoAdapter,
  type DemoBudget,
  type DemoStore,
} from "../../../../deploy/demo-core/src/index.ts";
import netlifyHandler, {
  config as netlifyConfig,
  createNetlifyHandler,
} from "../../../../deploy/netlify/netlify/functions/demo.ts";
import {
  createDenoHandler,
  REMOTE_ADDR_HEADER,
  withRemoteAddr,
} from "../../../../deploy/deno/handler.ts";
import { denoAdapter } from "../../../../deploy/deno/src/env.ts";
import { createNodeServer, requestFromNode } from "../../../../deploy/node/server.ts";
import {
  NODE_ADDR_HEADER,
  nodeAdapter,
  nodeOrigin,
} from "../../../../deploy/node/src/env.ts";
import {
  netlifyAdapter,
  withClientIp,
} from "../../../../deploy/netlify/src/env.ts";
import vercelHandler, {
  config as vercelConfig,
  createVercelHandler,
  requestWithOriginalPath,
  REWRITE_PATH_PARAM,
} from "../../../../deploy/vercel/entry.ts";
import { vercelAdapter } from "../../../../deploy/vercel/src/env.ts";
import { createDohResolver } from "../../../../deploy/shared/dns.ts";
import { createAsyncMemoryStore } from "../../../../deploy/shared/memory.ts";
import {
  createUnavailableStore,
  createUpstashStore,
  storeFromEnv,
} from "../../../../deploy/shared/upstash.ts";
import { createServer as createHttpServer, type Server } from "node:http";
import { GRAPHEWAY_VERSION } from "../../src/core/index.ts";

// ── Host entries: Vercel, Netlify, Deno, Node, KV/Upstash ──
//
// Hermetic only: fake requests, fake env, fake site, fake store, no account.
// The 0.4.0 18-test parity oracle in `demo.test.ts` still runs unchanged; this
// file proves the two new adapters feed the same core and the same statuses.

const START = Date.UTC(2026, 11, 4, 12, 0, 0);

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

function site(pageCount = 2): FakeSite {
  return async (url) => {
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /\n");
    if (url.pathname === "/") {
      return new Response(
        htmlPage("Home", Array.from({ length: pageCount }, (_, i) => `/p${i + 1}`)),
        { headers: { "content-type": "text/html" } },
      );
    }
    const page = /^\/p(\d+)$/.exec(url.pathname);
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

function hostDemo(adapter: DemoAdapter, budget: DemoBudget = {}) {
  let now = START;
  const demo = createHostedDemo({
    ...adapter,
    clock: () => now,
    budget: { ...(adapter.budget ?? {}), ...budget },
  });
  return {
    demo,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

function makeVercel(
  env: Record<string, string | undefined> = {},
  options: Parameters<typeof vercelAdapter>[1] = {},
): DemoAdapter {
  return vercelAdapter(
    {
      GRAPHEWAY_DEMO_ORIGIN: "https://vercel.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
      ...env,
    },
    options,
  );
}

function makeNetlify(
  env: Record<string, string | undefined> = {},
  options: Parameters<typeof netlifyAdapter>[1] = {},
): DemoAdapter {
  return netlifyAdapter(
    {
      GRAPHEWAY_DEMO_ORIGIN: "https://netlify.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
      ...env,
    },
    options,
  );
}

function makeDeno(
  env: Record<string, string | undefined> = {},
  options: Parameters<typeof denoAdapter>[1] = {},
): DemoAdapter {
  return denoAdapter(
    {
      GRAPHEWAY_DEMO_ORIGIN: "https://deno.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
      ...env,
    },
    options,
  );
}

function makeNode(
  env: Record<string, string | undefined> = {},
  options: Parameters<typeof nodeAdapter>[1] = {},
): DemoAdapter {
  return nodeAdapter(
    {
      GRAPHEWAY_DEMO_ORIGIN: "https://node.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
      ...env,
    },
    options,
  );
}

const HOSTS: Array<[string, () => DemoAdapter, string]> = [
  ["vercel", () => makeVercel(), "x-vercel-forwarded-for"],
  ["netlify", () => makeNetlify(), "x-nf-client-connection-ip"],
  ["deno", () => makeDeno(), "x-forwarded-for"],
  ["node", () => makeNode(), NODE_ADDR_HEADER],
];

// ── Adapter mapping ──

describe("Vercel adapter", () => {
  test("reads the Vercel forwarded IP, then x-forwarded-for, then one bucket", () => {
    const adapter = makeVercel();
    expect(adapter.name).toBe("vercel");
    expect(
      adapter.clientIp(
        new Request("https://demo.example", {
          headers: { "x-vercel-forwarded-for": "203.0.113.8, 10.0.0.1" },
        }),
      ),
    ).toBe("203.0.113.8");
    expect(
      adapter.clientIp(
        new Request("https://demo.example", { headers: { "x-forwarded-for": "198.51.100.4" } }),
      ),
    ).toBe("198.51.100.4");
    expect(adapter.clientIp(new Request("https://demo.example"))).toBe("unknown");
  });

  test("pins the origin from env, with a production-URL fallback", () => {
    expect(makeVercel().origin).toBe("https://vercel.example");
    expect(makeVercel({ GRAPHEWAY_DEMO_ORIGIN: undefined, VERCEL_PROJECT_PRODUCTION_URL: "preview.example" }).origin).toBe(
      "https://preview.example",
    );
    expect(makeVercel({ GRAPHEWAY_DEMO_ORIGIN: undefined, VERCEL_URL: "x.vercel.app" }).origin).toBe(
      "https://x.vercel.app",
    );
  });

  test("maps the budget env and the kill switch", () => {
    const adapter = makeVercel({
      GRAPHEWAY_DEMO_DAILY_CRAWLS: "12",
      GRAPHEWAY_DEMO_DAILY_PAGES: "96",
      GRAPHEWAY_DEMO_ISOLATE_CRAWLS: "3",
      GRAPHEWAY_DEMO_DISABLED: "true",
    });
    expect(adapter.budget).toEqual({ dailyCrawls: 12, dailyPages: 96, isolateCrawls: 3 });
    expect(adapter.disabled).toBe(true);
    expect(makeVercel({ GRAPHEWAY_DEMO_DAILY_CRAWLS: "zero" }).budget).toEqual({});
  });
});

describe("Netlify adapter", () => {
  test("reads the Netlify connection IP, then the context fallback, then one bucket", () => {
    const adapter = makeNetlify();
    expect(adapter.name).toBe("netlify");
    expect(
      adapter.clientIp(
        new Request("https://demo.example", {
          headers: { "x-nf-client-connection-ip": "203.0.113.9" },
        }),
      ),
    ).toBe("203.0.113.9");
    expect(
      adapter.clientIp(
        new Request("https://demo.example", { headers: { "x-netlify-client-ip": "198.51.100.7" } }),
      ),
    ).toBe("198.51.100.7");
    expect(adapter.clientIp(new Request("https://demo.example"))).toBe("unknown");
  });

  test("context.ip wins over a client-supplied identity header (BUG-30)", () => {
    const requestWithoutIp = new Request("https://demo.example/health");
    const withIp = withClientIp(requestWithoutIp, { ip: "203.0.113.10" });
    expect(withIp.headers.get("x-netlify-client-ip")).toBe("203.0.113.10");

    const forged = new Request("https://demo.example/health", {
      headers: { "x-netlify-client-ip": "198.51.100.9" },
    });
    expect(withClientIp(forged, { ip: "203.0.113.12" }).headers.get("x-netlify-client-ip")).toBe(
      "203.0.113.12",
    );

    // No context: the client cannot seed the entry's internal header.
    expect(withClientIp(forged, {}).headers.get("x-netlify-client-ip")).toBeNull();
  });

  test("pins the origin from env and maps the budget", () => {
    expect(makeNetlify().origin).toBe("https://netlify.example");
    expect(makeNetlify({ GRAPHEWAY_DEMO_ORIGIN: undefined, URL: "https://site.netlify.app" }).origin).toBe(
      "https://site.netlify.app",
    );
    expect(makeNetlify({ GRAPHEWAY_DEMO_DAILY_CRAWLS: "7" }).budget).toEqual({ dailyCrawls: 7 });
  });
});

describe("Deno adapter", () => {
  test("reads x-forwarded-for, then the socket fallback, then one bucket", () => {
    const adapter = makeDeno();
    expect(adapter.name).toBe("deno");
    expect(
      adapter.clientIp(
        new Request("https://demo.example", {
          headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" },
        }),
      ),
    ).toBe("203.0.113.9");
    expect(
      adapter.clientIp(
        new Request("https://demo.example", { headers: { "x-deno-remote-addr": "203.0.113.10" } }),
      ),
    ).toBe("203.0.113.10");
    expect(adapter.clientIp(new Request("https://demo.example"))).toBe("unknown");
  });

  test("pins the origin from env, keeps an invalid fallback, and maps the budget", () => {
    expect(makeDeno().origin).toBe("https://deno.example");
    expect(makeDeno({ GRAPHEWAY_DEMO_ORIGIN: "deno.example/" }).origin).toBe("https://deno.example");
    expect(denoAdapter({}).origin).toBe("https://demo.invalid");
    expect(makeDeno({ GRAPHEWAY_DEMO_DAILY_CRAWLS: "7" }).budget).toEqual({ dailyCrawls: 7 });
    expect(makeDeno({ GRAPHEWAY_DEMO_DISABLED: "yes" }).disabled).toBe(true);
  });
});

describe("Node adapter", () => {
  test("trusts only the server-owned address header", () => {
    const adapter = makeNode();
    expect(adapter.name).toBe("node");
    expect(
      adapter.clientIp(
        new Request("https://demo.example", {
          headers: { [NODE_ADDR_HEADER]: "203.0.113.20", "x-forwarded-for": "198.51.100.1" },
        }),
      ),
    ).toBe("203.0.113.20");
    expect(adapter.clientIp(new Request("https://demo.example"))).toBe("unknown");
  });

  test("pins the origin from env and falls back to the local listener", () => {
    expect(makeNode().origin).toBe("https://node.example");
    expect(makeNode({ GRAPHEWAY_DEMO_ORIGIN: "node.example/" }).origin).toBe("https://node.example");
    expect(nodeOrigin({})).toBe("http://localhost:3000");
    expect(nodeOrigin({ PORT: "8080" })).toBe("http://localhost:8080");
    expect(makeNode({ GRAPHEWAY_DEMO_DAILY_CRAWLS: "7" }).budget).toEqual({ dailyCrawls: 7 });
    expect(makeNode({ GRAPHEWAY_DEMO_DISABLED: "on" }).disabled).toBe(true);
  });
});

// ── The core contract through each new adapter ──

for (const [label, makeAdapter, ipHeader] of HOSTS) {
  describe(`${label} host contract`, () => {
    test("health, discovery and the manifest use the pinned origin", async () => {
      const { demo } = hostDemo(makeAdapter());
      const health = await demo.fetch(request("/health"));
      expect(health.status).toBe(200);
      expect(((await health.json()) as any).version).toBe(GRAPHEWAY_VERSION);

      const discovery = await demo.fetch(request("/.well-known/agent"));
      expect(discovery.status).toBe(200);
      const body = (await discovery.json()) as any;
      expect(body.url).toBe(makeAdapter().origin);
      expect(body.endpoints.manifest).toBe(`${makeAdapter().origin}/agent`);

      const manifest = await demo.fetch(request("/agent"));
      expect(manifest.status).toBe(200);
      expect(((await manifest.json()) as any).site.name).toBe("Grapheway Hosted MCP");
    });

    test("an unsafe target is a 400 before any fetch, trailing dot included", async () => {
      const stub = stubFetch(site());
      try {
        const { demo } = hostDemo(makeAdapter());
        for (const target of [
          "http://127.0.0.1",
          "http://localhost",
          "http://localhost./",
          "http://metadata.google.internal./",
          "file:///etc/passwd",
        ]) {
          const res = await demo.fetch(request(`/graph?url=${encodeURIComponent(target)}`));
          expect(res.status, `${label} ${target}`).toBe(400);
        }
        expect(stub.calls.length).toBe(0);
      } finally {
        stub.restore();
      }
    });

    test("a public target serves the viewer and the graph from one crawl", async () => {
      const stub = stubFetch(site(2));
      try {
        const { demo } = hostDemo(makeAdapter());
        const target = "https://site.example";

        const viewer = await demo.fetch(request(`/graph?url=${encodeURIComponent(target)}`));
        expect(viewer.status).toBe(200);
        expect(viewer.headers.get("content-type")).toContain("text/html");
        expect(pageRequests(stub.calls).length).toBe(3);

        const graph = await demo.fetch(request(`/graph/v1/graph?url=${encodeURIComponent(target)}`));
        expect(graph.status).toBe(200);
        const body = (await graph.json()) as { nodes: Array<{ id: string }> };
        expect(body.nodes.some((node) => node.id === target)).toBe(true);
        expect(pageRequests(stub.calls).length).toBe(3);

        const summary = await demo.fetch(request(`/graph/v1?url=${encodeURIComponent(target)}`));
        expect(summary.status).toBe(200);
        expect(((await summary.json()) as any).nodes).toBeGreaterThan(0);
      } finally {
        stub.restore();
      }
    });

    test("MCP initialize works through the adapter", async () => {
      const stub = stubFetch(site(2));
      try {
        const { demo } = hostDemo(makeAdapter());
        const res = await demo.fetch(
          request("/mcp?url=https%3A%2F%2Fsite.example", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method: "initialize",
              params: {
                protocolVersion: "2025-03-26",
                capabilities: {},
                clientInfo: { name: "test", version: "1" },
              },
            }),
          }),
        );
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(body.result.serverInfo.name).toContain("grapheway");
      } finally {
        stub.restore();
      }
    });

    test("the rate bucket is per client IP from the platform header", async () => {
      const { demo } = hostDemo(makeAdapter());
      const headers = { [ipHeader]: "203.0.113.40" };
      for (let i = 0; i < 30; i++) {
        const res = await demo.fetch(request("/graph/v1?url=http://127.0.0.1", { headers }));
        expect(res.status).toBe(400);
      }
      const limited = await demo.fetch(request("/graph/v1?url=http://127.0.0.1", { headers }));
      expect(limited.status).toBe(429);
      expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
    });

    test("an exhausted crawl budget is a 503 with retry-after", async () => {
      const stub = stubFetch(site(2));
      try {
        const { demo } = hostDemo(makeAdapter(), { dailyCrawls: 1 });
        expect((await demo.fetch(request("/graph/v1?url=https://a.example"))).status).toBe(200);
        const blocked = await demo.fetch(request("/graph/v1?url=https://b.example"));
        expect(blocked.status).toBe(503);
        expect(blocked.headers.get("retry-after")).toMatch(/^\d+$/);
        expect(pageRequests(stub.calls).some((href) => href.includes("b.example"))).toBe(false);
      } finally {
        stub.restore();
      }
    });

    test("the kill switch is a 503 with retry-after on every route", async () => {
      const adapter = { ...makeAdapter(), disabled: true };
      const { demo } = hostDemo(adapter);
      for (const path of ["/health", "/.well-known/agent", "/agent", "/graph?url=https://site.example"]) {
        const res = await demo.fetch(request(path));
        expect(res.status, `${label} ${path}`).toBe(503);
        expect(res.headers.get("retry-after")).toBe("3600");
      }
    });
  });
}

// ── The thin Vercel entry ──

describe("Vercel entry", () => {
  test("declares the edge runtime and restores the pre-rewrite path", () => {
    expect(vercelConfig.runtime).toBe("edge");
    expect(typeof vercelHandler).toBe("function");
    const original = request(
      `/api?${REWRITE_PATH_PARAM}=%2Fgraph&url=https%3A%2F%2Fsite.example`,
    );
    const restored = requestWithOriginalPath(original);
    const url = new URL(restored.url);
    expect(url.pathname).toBe("/graph");
    expect(url.searchParams.get("url")).toBe("https://site.example");
    expect(url.searchParams.get(REWRITE_PATH_PARAM)).toBeNull();
    expect(requestWithOriginalPath(request("/health")).url).toBe("https://demo.example/health");
  });

  test("serves health and discovery through the Web fetch handler", async () => {
    const handler = createVercelHandler({
      GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
    });
    const health = await handler(request("/health"));
    expect(health.status).toBe(200);
    const discovery = await handler(request("/.well-known/agent"));
    expect(discovery.status).toBe(200);
    expect(((await discovery.json()) as any).url).toBe("https://pinned.example");
  });

  test("a rewritten /graph request reaches the viewer", async () => {
    const stub = stubFetch(site(2));
    try {
      const handler = createVercelHandler({
        GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
        GRAPHEWAY_DEMO_RESOLVE: "off",
      });
      const res = await handler(
        request(`/api?${REWRITE_PATH_PARAM}=%2Fgraph&url=https%3A%2F%2Fsite.example`),
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      expect(pageRequests(stub.calls).length).toBe(3);
    } finally {
      stub.restore();
    }
  });

  test("a rewritten MCP POST keeps its body", async () => {
    const stub = stubFetch(site(2));
    try {
      const handler = createVercelHandler({
        GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
        GRAPHEWAY_DEMO_RESOLVE: "off",
      });
      const res = await handler(
        request(
          `/api?${REWRITE_PATH_PARAM}=%2Fmcp&url=https%3A%2F%2Fsite.example`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method: "initialize",
              params: {
                protocolVersion: "2025-03-26",
                capabilities: {},
                clientInfo: { name: "test", version: "1" },
              },
            }),
          },
        ),
      );
      expect(res.status).toBe(200);
      expect(((await res.json()) as any).result).toBeDefined();
    } finally {
      stub.restore();
    }
  });
});

// ── The thin Netlify entry ──

describe("Netlify entry", () => {
  test("declares one catch-all path and adds context.ip", async () => {
    expect(netlifyConfig.path).toBe("/*");
    expect(typeof netlifyHandler).toBe("function");
    const handler = createNetlifyHandler({
      GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
    });
    const health = await handler(request("/health"), { ip: "203.0.113.50" });
    expect(health.status).toBe(200);
    const discovery = await handler(request("/.well-known/agent"), { ip: "203.0.113.50" });
    expect(((await discovery.json()) as any).url).toBe("https://pinned.example");
  });

  test("context.ip feeds the rate bucket when the platform header is absent", async () => {
    const handler = createNetlifyHandler({
      GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
    });
    const context = { ip: "203.0.113.51" };
    for (let i = 0; i < 30; i++) {
      expect((await handler(request("/graph/v1?url=http://127.0.0.1"), context)).status).toBe(400);
    }
    const limited = await handler(request("/graph/v1?url=http://127.0.0.1"), context);
    expect(limited.status).toBe(429);
  });

  test("a forged x-netlify-client-ip cannot pick a fresh rate bucket (BUG-30)", async () => {
    const handler = createNetlifyHandler({
      GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
    });
    const context = { ip: "203.0.113.53" };
    for (let i = 0; i < 30; i++) {
      const res = await handler(
        request("/graph/v1?url=http://127.0.0.1", {
          headers: { "x-netlify-client-ip": `198.51.100.${i + 1}` },
        }),
        context,
      );
      expect(res.status).toBe(400);
    }
    const limited = await handler(
      request("/graph/v1?url=http://127.0.0.1", {
        headers: { "x-netlify-client-ip": "198.51.100.99" },
      }),
      context,
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  test("a forged platform IP header cannot override context.ip (BUG-30)", async () => {
    const handler = createNetlifyHandler({
      GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
    });
    const context = { ip: "203.0.113.54" };
    for (let i = 0; i < 30; i++) {
      const res = await handler(
        request("/graph/v1?url=http://127.0.0.1", {
          headers: { "x-nf-client-connection-ip": `198.51.100.${i + 1}` },
        }),
        context,
      );
      expect(res.status).toBe(400);
    }
    const limited = await handler(
      request("/graph/v1?url=http://127.0.0.1", {
        headers: { "x-nf-client-connection-ip": "198.51.100.200" },
      }),
      context,
    );
    expect(limited.status).toBe(429);
  });

  test("serves the viewer through the default function", async () => {
    const stub = stubFetch(site(2));
    try {
      const handler = createNetlifyHandler({
        GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
        GRAPHEWAY_DEMO_RESOLVE: "off",
      });
      const res = await handler(request("/graph?url=https%3A%2F%2Fsite.example"), {
        ip: "203.0.113.52",
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
    } finally {
      stub.restore();
    }
  });

  test("a POST body survives the context.ip request rebuild", async () => {
    const stub = stubFetch(site(2));
    try {
      const handler = createNetlifyHandler({
        GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
        GRAPHEWAY_DEMO_RESOLVE: "off",
      });
      const res = await handler(
        request("/mcp?url=https%3A%2F%2Fsite.example", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: {
              protocolVersion: "2025-03-26",
              capabilities: {},
              clientInfo: { name: "test", version: "1" },
            },
          }),
        }),
        { ip: "203.0.113.53" },
      );
      expect(res.status).toBe(200);
      expect(((await res.json()) as any).result).toBeDefined();
    } finally {
      stub.restore();
    }
  });
});

// ── The thin Deno entry ──

describe("Deno entry", () => {
  test("serves health and discovery with the env from main", async () => {
    const handler = createDenoHandler({
      GRAPHEWAY_DEMO_ORIGIN: "https://deno.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
    });
    const health = await handler(request("/health"));
    expect(health.status).toBe(200);
    expect(((await health.json()) as any).version).toBe(GRAPHEWAY_VERSION);

    const discovery = await handler(request("/.well-known/agent"));
    expect(discovery.status).toBe(200);
    expect(((await discovery.json()) as any).url).toBe("https://deno.example");
  });

  test("the runtime address replaces a forged internal header", () => {
    const forged = new Request("https://demo.example/health", {
      headers: { [REMOTE_ADDR_HEADER]: "203.0.113.99" },
    });
    const rebuilt = withRemoteAddr(forged, { remoteAddr: { hostname: "203.0.113.7" } });
    expect(rebuilt.headers.get(REMOTE_ADDR_HEADER)).toBe("203.0.113.7");
  });

  test("a forged internal header is removed when the runtime has no address", () => {
    const forged = new Request("https://demo.example/health", {
      headers: { [REMOTE_ADDR_HEADER]: "203.0.113.99" },
    });
    expect(withRemoteAddr(forged, {}).headers.get(REMOTE_ADDR_HEADER)).toBeNull();
  });

  test("a POST body survives the request rebuild", async () => {
    const stub = stubFetch(site(2));
    try {
      const handler = createDenoHandler({
        GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example",
        GRAPHEWAY_DEMO_RESOLVE: "off",
      });
      const res = await handler(
        request("/mcp?url=https%3A%2F%2Fsite.example", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: {
              protocolVersion: "2025-03-26",
              capabilities: {},
              clientInfo: { name: "test", version: "1" },
            },
          }),
        }),
        { remoteAddr: { hostname: "203.0.113.7" } },
      );
      expect(res.status).toBe(200);
      expect(((await res.json()) as any).result).toBeDefined();
    } finally {
      stub.restore();
    }
  });
});

// ── Shared store: Upstash / Vercel KV ──

interface FakeUpstash {
  calls: unknown[][];
  map: Map<string, string>;
  fetch: typeof fetch;
}

function fakeUpstash(): FakeUpstash {
  const map = new Map<string, string>();
  const calls: unknown[][] = [];
  const fetchImpl = (async (_input: string | URL | Request, init?: RequestInit) => {
    const command = JSON.parse(String(init?.body ?? "[]")) as unknown[];
    calls.push(command);
    const name = String(command[0] ?? "");
    if (name === "GET") {
      return Response.json({ result: map.get(String(command[1])) ?? null });
    }
    if (name === "SET") {
      map.set(String(command[1]), String(command[2]));
      return Response.json({ result: "OK" });
    }
    if (name === "DEL") {
      map.delete(String(command[1]));
      return Response.json({ result: 1 });
    }
    if (name === "EVAL") {
      const key = String(command[3]);
      const amount = Number(command[4]);
      const previous = Number(map.get(key) ?? 0);
      const next = previous + amount;
      map.set(key, String(next));
      return Response.json({ result: next });
    }
    return Response.json({ error: "unknown command" });
  }) as typeof fetch;
  return { calls, map, fetch: fetchImpl };
}

describe("Upstash / Vercel KV store", () => {
  test("implements get, set, delete and the atomic counter", async () => {
    const fake = fakeUpstash();
    const store = createUpstashStore({
      url: "https://kv.example/",
      token: "test-token",
      fetch: fake.fetch,
    });

    expect(await store.get("cache:x", START)).toBeUndefined();
    await store.set("cache:x", { graph: { nodes: [] } }, START + 1_000, START);
    expect(await store.get("cache:x", START)).toEqual({ graph: { nodes: [] } });
    expect(fake.calls[1]).toEqual([
      "SET",
      "cache:x",
      JSON.stringify({ graph: { nodes: [] } }),
      "PX",
      "1000",
    ]);

    expect(await store.incr("rate:x", 1, START, START + 60_000)).toBe(1);
    expect(await store.incr("rate:x", 1, START, START + 60_000)).toBe(2);
    expect((fake.calls.at(-1) as unknown[])[0]).toBe("EVAL");

    await store.delete("cache:x");
    expect(await store.get("cache:x", START)).toBeUndefined();
  });

  test("stores a far-future index without a TTL and never writes an expired value", async () => {
    const fake = fakeUpstash();
    const store = createUpstashStore({
      url: "https://kv.example",
      token: "t",
      fetch: fake.fetch,
    });
    await store.set("cache:index", ["cache:x"], Number.MAX_SAFE_INTEGER, START);
    expect(fake.calls[0]).toEqual(["SET", "cache:index", JSON.stringify(["cache:x"])]);

    await store.set("cache:expired", "x", START - 1, START);
    expect(fake.calls.length).toBe(1);
  });

  test("a REST error throws, and the core turns it into a 503", async () => {
    const failing = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    const store = createUpstashStore({ url: "https://kv.example", token: "t", fetch: failing });
    let thrown: unknown;
    try {
      await store.get("x", START);
    } catch (error) {
      thrown = error;
    }
    expect(String(thrown)).toContain("500");

    const stub = stubFetch(site(2));
    try {
      const demo = createHostedDemo({
        name: "vercel",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.60",
        clock: () => START,
        store,
      });
      const res = await demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
      expect(stub.calls.length).toBe(0);
    } finally {
      stub.restore();
    }
  });

  test("a shared store bounds the host daily budget and skips the per-isolate cap", async () => {
    const fake = fakeUpstash();
    const store = createUpstashStore({ url: "https://kv.example", token: "t", fetch: fake.fetch });
    const stub = stubFetch(site(2));
    try {
      const demo = createHostedDemo({
        name: "vercel",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.63",
        clock: () => START,
        store,
        budget: { dailyCrawls: 2, isolateCrawls: 1 },
      });
      expect((await demo.fetch(request("/graph/v1?url=https://a.example"))).status).toBe(200);
      expect((await demo.fetch(request("/graph/v1?url=https://b.example"))).status).toBe(200);
      const blocked = await demo.fetch(request("/graph/v1?url=https://c.example"));
      expect(blocked.status).toBe(503);
      expect(fake.calls.some((command) => String(command[1] ?? "").startsWith("budget:isolate:"))).toBe(
        false,
      );
    } finally {
      stub.restore();
    }
  });

  test("never receives crawled page HTML", async () => {
    const fake = fakeUpstash();
    const store = createUpstashStore({ url: "https://kv.example", token: "t", fetch: fake.fetch });
    const stub = stubFetch(site(2));
    try {
      const demo = createHostedDemo({
        name: "vercel",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.61",
        clock: () => START,
        store,
      });
      expect((await demo.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);
      const serialized = JSON.stringify(fake.calls);
      expect(serialized).not.toContain("<!doctype html>");
      for (const command of fake.calls) {
        const key = String(command[1] ?? "");
        expect(key.startsWith("page:")).toBe(false);
      }
      // The snapshot and the counters are there.
      expect([...fake.map.keys()].some((key) => key.startsWith("cache:"))).toBe(true);
    } finally {
      stub.restore();
    }
  });

  test("a cold instance charges the page budget for a live resources/read (BUG-32)", async () => {
    const fake = fakeUpstash();
    const store = createUpstashStore({ url: "https://kv.example", token: "t", fetch: fake.fetch });
    const stub = stubFetch(site(2));
    try {
      const instanceA = createHostedDemo({
        name: "vercel",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.80",
        clock: () => START,
        store,
      });
      expect((await instanceA.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);

      const day = dayWindow(START).key;
      const pagesBefore = Number(fake.map.get(`budget:pages:${day}`) ?? 0);
      expect(pagesBefore).toBe(3);

      // A fresh instance shares the snapshot but not the instance-local page
      // bodies. The explicit markdown read is a live page fetch and must be
      // charged to the same daily page counter as the crawl.
      const instanceB = createHostedDemo({
        name: "vercel",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.81",
        clock: () => START,
        store,
      });
      const res = await instanceB.fetch(
        request("/mcp?url=https%3A%2F%2Fsite.example", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            method: "resources/read",
            params: { uri: `grapheway://node/${encodeURIComponent("https://site.example/p1")}` },
          }),
        }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.result?.contents?.[0]?.text).toContain("Page 1");

      const pagesAfter = Number(fake.map.get(`budget:pages:${day}`) ?? 0);
      expect(pagesAfter).toBe(pagesBefore + 1);
    } finally {
      stub.restore();
    }
  });

  test("an exhausted shared page budget refuses a cold read with 503 and no fetch (BUG-32)", async () => {
    const fake = fakeUpstash();
    const store = createUpstashStore({ url: "https://kv.example", token: "t", fetch: fake.fetch });
    const stub = stubFetch(site(2));
    try {
      const instanceA = createHostedDemo({
        name: "vercel",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.82",
        clock: () => START,
        store,
        budget: { dailyPages: 3 },
      });
      expect((await instanceA.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);

      const pagesBeforeRead = pageRequests(stub.calls).length;
      const instanceB = createHostedDemo({
        name: "vercel",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.83",
        clock: () => START,
        store,
        budget: { dailyPages: 3 },
      });
      const res = await instanceB.fetch(
        request("/mcp?url=https%3A%2F%2Fsite.example", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 3,
            method: "resources/read",
            params: { uri: `grapheway://node/${encodeURIComponent("https://site.example/p1")}` },
          }),
        }),
      );
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
      expect(pageRequests(stub.calls).length).toBe(pagesBeforeRead);
    } finally {
      stub.restore();
    }
  });

  test("a non-numeric page counter is a fail-closed 503 (BUG-33)", async () => {
    const stub = stubFetch(site(2));
    try {
      const store: DemoStore = {
        shared: true,
        get: async () => undefined,
        set: async () => {},
        delete: async () => {},
        incr: async (key, amount) =>
          String(key).startsWith("budget:pages:") ? ("NaN" as unknown as number) : amount,
      };
      const demo = createHostedDemo({
        name: "vercel",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.64",
        clock: () => START,
        store,
      });
      const res = await demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
      expect(stub.calls.length).toBe(0);
    } finally {
      stub.restore();
    }
  });

  test("store selection is opt-in, and a broken selection fails closed", async () => {
    expect(storeFromEnv({})).toBeUndefined();
    expect(storeFromEnv({ GRAPHEWAY_DEMO_STORE: "memory" })).toBeUndefined();

    const missing = storeFromEnv({ GRAPHEWAY_DEMO_STORE: "upstash" });
    expect(missing).toBeDefined();
    let thrown: unknown;
    try {
      await missing!.get("x", START);
    } catch (error) {
      thrown = error;
    }
    expect(String(thrown)).toMatch(/not configured/i);

    const unknown = storeFromEnv({ GRAPHEWAY_DEMO_STORE: "redis" });
    let unknownThrown: unknown;
    try {
      await unknown!.get("x", START);
    } catch (error) {
      unknownThrown = error;
    }
    expect(String(unknownThrown)).toMatch(/unknown GRAPHEWAY_DEMO_STORE/i);

    const fake = fakeUpstash();
    const selected = storeFromEnv(
      {
        GRAPHEWAY_DEMO_STORE: "kv",
        KV_REST_API_URL: "https://kv.example",
        KV_REST_API_TOKEN: "t",
      },
      fake.fetch,
    );
    await selected!.set("x", 1, START + 1_000, START);
    expect(fake.calls.length).toBe(1);
  });

  test("an unavailable store is a 503 on the first expensive route", async () => {
    const demo = createHostedDemo({
      name: "netlify",
      origin: "https://demo.example",
      clientIp: () => "203.0.113.62",
      clock: () => START,
      store: createUnavailableStore("shared state is not configured"),
    });
    const res = await demo.fetch(request("/graph/v1?url=https://site.example"));
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
  });
});

// ── Async store seam ──

describe("async DemoStore seam", () => {
  test("ten concurrent identical requests through an async store make one crawl", async () => {
    const stub = stubFetch(site(3));
    try {
      const demo = createHostedDemo({
        name: "async",
        origin: "https://demo.example",
        clientIp: (req) => req.headers.get("x-test-ip") ?? "203.0.113.70",
        clock: () => START,
        store: createAsyncMemoryStore(),
      });
      const responses = await Promise.all(
        Array.from({ length: 10 }, () =>
          demo.fetch(
            request("/graph/v1?url=https://site.example", { headers: { "x-test-ip": "203.0.113.71" } }),
          ),
        ),
      );
      expect(responses.every((res) => res.status === 200)).toBe(true);
      expect(stub.calls.filter((href) => new URL(href).pathname === "/").length).toBe(1);
    } finally {
      stub.restore();
    }
  });

  test("the snapshot survives the async store round-trip", async () => {
    const stub = stubFetch(site(2));
    try {
      const demo = createHostedDemo({
        name: "async",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.72",
        clock: () => START,
        store: createAsyncMemoryStore(),
      });
      expect((await demo.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);
      const crawls = pageRequests(stub.calls).length;
      expect((await demo.fetch(request("/graph/v1?url=https://SITE.example"))).status).toBe(200);
      expect(pageRequests(stub.calls).length).toBe(crawls);
    } finally {
      stub.restore();
    }
  });
});

// ── DNS-over-HTTPS resolver ──

describe("DoH resolver", () => {
  test("resolves A and AAAA once, caches, and normalizes the trailing dot", async () => {
    const calls: string[] = [];
    const doh = (async (input: string | URL | Request) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      calls.push(url.href);
      const type = url.searchParams.get("type");
      const answer =
        type === "1"
          ? [{ type: 1, data: "93.184.216.34" }]
          : [{ type: 28, data: "2606:4700::1" }];
      return Response.json({ Status: 0, Answer: answer });
    }) as typeof fetch;

    const resolve = createDohResolver({ fetch: doh, now: () => 1_000 });
    expect(await resolve("Site.Example.")).toEqual(["93.184.216.34", "2606:4700::1"]);
    expect(calls.length).toBe(2);
    expect(calls.some((href) => href.includes("name=site.example"))).toBe(true);

    expect(await resolve("site.example")).toEqual(["93.184.216.34", "2606:4700::1"]);
    expect(calls.length).toBe(2);
  });

  test("a private answer is rejected before any crawl", async () => {
    const stub = stubFetch(site(2));
    try {
      const { demo } = hostDemo(makeVercel({}, { resolveHost: async () => ["10.0.0.5"] }));
      const res = await demo.fetch(request("/graph?url=https://site.example"));
      expect(res.status).toBe(400);
      expect(stub.calls.length).toBe(0);
    } finally {
      stub.restore();
    }
  });

  test("a resolver failure is a fail-closed 400", async () => {
    const stub = stubFetch(site(2));
    try {
      const { demo } = hostDemo(
        makeNetlify({}, {
          resolveHost: async () => {
            throw new Error("dns down");
          },
        }),
      );
      const res = await demo.fetch(request("/graph?url=https://site.example"));
      expect(res.status).toBe(400);
      expect(stub.calls.length).toBe(0);
    } finally {
      stub.restore();
    }
  });

  test("a stalled lookup aborts at the deadline and is a fail-closed 400 (BUG-34)", async () => {
    const stalled = ((_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("aborted", "AbortError")),
          { once: true },
        );
      })) as unknown as typeof fetch;

    const resolve = createDohResolver({ fetch: stalled, timeoutMs: 20 });
    await expect(resolve("site.example")).rejects.toThrow();

    const stub = stubFetch(site(2));
    try {
      const { demo } = hostDemo(
        makeNetlify({}, { resolveHost: createDohResolver({ fetch: stalled, timeoutMs: 20 }) }),
      );
      const res = await demo.fetch(request("/graph?url=https://site.example"));
      expect(res.status).toBe(400);
      expect(stub.calls.length).toBe(0);
    } finally {
      stub.restore();
    }
  });
});

// ── The self-hosted Node/Bun entry ──

async function listenOnNode(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address !== "object") throw new Error("no listener address");
  return `http://127.0.0.1:${address.port}`;
}

async function closeNode(server: Server): Promise<void> {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections?.();
  });
}

describe("Node entry", () => {
  test("serves health and an MCP initialize over real HTTP", async () => {
    const originalFetch = globalThis.fetch;
    const stub = stubFetch(site(2));
    const server = createNodeServer({
      GRAPHEWAY_DEMO_ORIGIN: "https://node.example",
      GRAPHEWAY_DEMO_RESOLVE: "off",
    });
    try {
      const base = await listenOnNode(server);
      const health = await originalFetch(`${base}/health`);
      expect(health.status).toBe(200);
      expect(((await health.json()) as any).version).toBe(GRAPHEWAY_VERSION);

      const mcp = await originalFetch(`${base}/mcp?url=https%3A%2F%2Fsite.example`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "node-smoke", version: "1" },
          },
        }),
      });
      expect(mcp.status).toBe(200);
      const body = (await mcp.json()) as any;
      expect(body.result.serverInfo.name).toContain("grapheway");
      expect(body.result.serverInfo.version).toBe(GRAPHEWAY_VERSION);
    } finally {
      await closeNode(server);
      stub.restore();
    }
  });

  test("uses the socket address and ignores forged identity headers", async () => {
    const seen: Array<string | null> = [];
    const server = createHttpServer((req, res) => {
      const rebuilt = requestFromNode(req, "https://node.example", { trustProxy: false });
      seen.push(rebuilt.headers.get(NODE_ADDR_HEADER));
      res.end("ok");
    });
    try {
      const base = await listenOnNode(server);
      await fetch(`${base}/health`, {
        headers: {
          [NODE_ADDR_HEADER]: "6.6.6.6",
          "x-forwarded-for": "7.7.7.7",
        },
      });
      expect(seen[0]).toMatch(/127\.0\.0\.1/);
    } finally {
      await closeNode(server);
    }
  });

  test("reads the forwarded IP only when the proxy is trusted", async () => {
    const seen: Array<string | null> = [];
    const server = createHttpServer((req, res) => {
      const rebuilt = requestFromNode(req, "https://node.example", { trustProxy: true });
      seen.push(rebuilt.headers.get(NODE_ADDR_HEADER));
      res.end("ok");
    });
    try {
      const base = await listenOnNode(server);
      await fetch(`${base}/health`, {
        headers: { [NODE_ADDR_HEADER]: "6.6.6.6", "x-forwarded-for": "7.7.7.7, 10.0.0.1" },
      });
      expect(seen[0]).toBe("7.7.7.7");
    } finally {
      await closeNode(server);
    }
  });
});

// ── Purity and the BUG-23 literal guard ──

describe("demo core purity", () => {
  test("the shared core imports no Node builtin, reads no process and names no cf- header", async () => {
    const root = new URL("../../../../deploy/demo-core/src/", import.meta.url);
    const glob = new Bun.Glob("*.ts");
    let files = 0;
    for await (const file of glob.scan({ cwd: root.pathname })) {
      files++;
      const source = await Bun.file(new URL(file, root)).text();
      expect(source, file).not.toMatch(/(?:from|require\s*\(|import\s*\()\s*["']node:/);
      expect(source, file).not.toMatch(/\bprocess\.(?:env|argv|platform|cwd|exit)\b/);
      expect(source, file).not.toMatch(/\bcf-[a-z]/i);
      expect(source, file).not.toMatch(/\bvercel\b|\bnetlify\b/i);
    }
    expect(files).toBeGreaterThan(0);
  });

  test("the literal guard also rejects the FQDN spellings end to end", () => {
    for (const target of [
      "http://localhost./",
      "http://metadata.google.internal./",
      "http://app.local./",
    ]) {
      expect(isSafeUrl(target), target).toBe(false);
    }
  });
});
