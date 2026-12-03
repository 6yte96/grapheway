import { describe, expect, test } from "bun:test";
import {
  createHostedDemo,
  createMemoryStore,
  DEFAULT_BUDGET,
  demoCacheKey,
  type DemoAdapter,
  type DemoBudget,
  type DemoStore,
} from "../../../../deploy/demo-core/src/index.ts";

// ── The 0.4.0 demo resource budget (ADR-003 §4) ──
//
// Every test uses a fake clock, a fake site and an in-process store. No
// network, no environment.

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

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

type FakeSite = (url: URL, init?: RequestInit) => Response | Promise<Response>;

function site(pageCount = 12, delayMs = 0): FakeSite {
  return async (url, init) => {
    if (delayMs > 0) await sleep(delayMs, init?.signal);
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
  const store = adapter.store ?? createMemoryStore();
  const demo = createHostedDemo({
    name: "test-host",
    origin: "https://demo.example",
    clientIp: (req) => req.headers.get("x-test-ip") ?? "203.0.113.1",
    clock: () => now,
    store,
    budget,
    ...adapter,
  });
  return {
    demo,
    store,
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("crawl budget", () => {
  test("a crawl stops at 8 pages; the 9th is never fetched", async () => {
    const stub = stubFetch(site(12));
    try {
      const { demo } = makeDemo();
      const res = await demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(res.status).toBe(200);
      expect(pageRequests(stub.calls).length).toBe(8);
      expect(stub.calls.some((href) => new URL(href).pathname === "/p9")).toBe(false);
    } finally {
      stub.restore();
    }
  });

  test("a crawl past the deadline returns 503 with retry-after (15s by default)", async () => {
    expect(DEFAULT_BUDGET.crawlDeadlineMs).toBe(15_000);
    const stub = stubFetch(site(12, 60_000));
    try {
      const { demo } = makeDemo({ crawlDeadlineMs: 120 });
      const started = performance.now();
      const res = await demo.fetch(request("/graph/v1?url=https://slow.example"));
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
      expect(performance.now() - started).toBeLessThan(2_000);
    } finally {
      stub.restore();
    }
  });

  test("ten concurrent identical requests cause one crawl", async () => {
    const stub = stubFetch(site(12));
    try {
      const { demo } = makeDemo();
      const responses = await Promise.all(
        Array.from({ length: 10 }, () =>
          demo.fetch(
            request("/graph/v1?url=https://site.example", { headers: { "x-test-ip": "203.0.113.20" } }),
          ),
        ),
      );
      expect(responses.every((res) => res.status === 200)).toBe(true);
      expect(stub.calls.filter((href) => new URL(href).pathname === "/").length).toBe(1);
    } finally {
      stub.restore();
    }
  });

  test("a successful snapshot is cached for ten minutes", async () => {
    const stub = stubFetch(site(3));
    try {
      const { demo, advance } = makeDemo();
      expect((await demo.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);
      const crawls = pageRequests(stub.calls).length;

      advance(9 * 60_000);
      expect((await demo.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);
      expect(pageRequests(stub.calls).length).toBe(crawls);

      advance(2 * 60_000);
      expect((await demo.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);
      expect(pageRequests(stub.calls).length).toBeGreaterThan(crawls);
    } finally {
      stub.restore();
    }
  });

  test("a failure is cached for 60 seconds", async () => {
    const stub = stubFetch(async () => new Response("boom", { status: 500 }));
    try {
      const { demo, advance } = makeDemo();
      expect((await demo.fetch(request("/graph/v1?url=https://dead.example"))).status).toBe(502);
      const afterFirst = stub.calls.length;

      expect((await demo.fetch(request("/graph/v1?url=https://dead.example"))).status).toBe(502);
      expect(stub.calls.length).toBe(afterFirst);

      advance(61_000);
      expect((await demo.fetch(request("/graph/v1?url=https://dead.example"))).status).toBe(502);
      expect(stub.calls.length).toBeGreaterThan(afterFirst);
    } finally {
      stub.restore();
    }
  });

  test("the daily crawl budget refuses the next target with 503", async () => {
    const stub = stubFetch(site(1));
    try {
      const { demo } = makeDemo({ dailyCrawls: 2 });
      expect((await demo.fetch(request("/graph/v1?url=https://a.example"))).status).toBe(200);
      expect((await demo.fetch(request("/graph/v1?url=https://b.example"))).status).toBe(200);
      const refused = await demo.fetch(request("/graph/v1?url=https://c.example"));
      expect(refused.status).toBe(503);
      expect(refused.headers.get("retry-after")).toMatch(/^\d+$/);
      expect(String(((await refused.json()) as any).error)).toMatch(/budget/i);
    } finally {
      stub.restore();
    }
  });

  test("the per-isolate crawl cap is enforced separately", async () => {
    const stub = stubFetch(site(1));
    try {
      const { demo } = makeDemo({ dailyCrawls: 300, isolateCrawls: 1 });
      expect((await demo.fetch(request("/graph/v1?url=https://a.example"))).status).toBe(200);
      const refused = await demo.fetch(request("/graph/v1?url=https://b.example"));
      expect(refused.status).toBe(503);
      expect(String(((await refused.json()) as any).error)).toMatch(/isolate/i);
    } finally {
      stub.restore();
    }
  });

  test("the daily page budget shortens the crawl and then refuses", async () => {
    const stub = stubFetch(site(12));
    try {
      const { demo } = makeDemo({ dailyPages: 3 });
      expect((await demo.fetch(request("/graph/v1?url=https://a.example"))).status).toBe(200);
      expect(pageRequests(stub.calls).length).toBe(3);
      const refused = await demo.fetch(request("/graph/v1?url=https://b.example"));
      expect(refused.status).toBe(503);
      expect(String(((await refused.json()) as any).error)).toMatch(/page budget/i);
    } finally {
      stub.restore();
    }
  });

  test("a store throw returns 503, never an uncounted crawl", async () => {
    const failing: DemoStore = {
      get() {
        throw new Error("store down");
      },
      set() {
        throw new Error("store down");
      },
      delete() {
        throw new Error("store down");
      },
      incr() {
        throw new Error("store down");
      },
    };
    const { demo } = makeDemo({}, { store: failing });
    const res = await demo.fetch(request("/graph/v1?url=https://site.example"));
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
  });
});

describe("kill switch", () => {
  test("a disabled demo answers every route with 503 and retry-after", async () => {
    const { demo } = makeDemo({}, { disabled: true });
    for (const path of ["/health", "/.well-known/agent", "/agent", "/graph/v1?url=https://site.example"]) {
      const res = await demo.fetch(request(path));
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toBe("3600");
    }
    const options = await demo.fetch(request("/mcp", { method: "OPTIONS" }));
    expect(options.status).toBe(503);
  });
});

describe("snapshot", () => {
  test("the cache holds a JSON snapshot, not a live agent", async () => {
    const stub = stubFetch(site(3));
    try {
      const { demo, store, now } = makeDemo();
      expect((await demo.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);
      const snapshot = store.get(demoCacheKey("https://site.example"), now()) as any;
      expect(snapshot).toBeDefined();
      expect(Object.keys(snapshot).sort()).toEqual(["config", "expiresAt", "graph"]);
      expect(typeof snapshot.expiresAt).toBe("number");
      expect(snapshot.config.url).toBe("https://site.example");

      // structuredClone rejects functions and class instances; a plain object
      // with a live agent would fail here.
      const clone = structuredClone(snapshot);
      expect(clone.graph.nodes.length).toBe(snapshot.graph.nodes.length);
      expect(clone.graph.edges.length).toBe(snapshot.graph.edges.length);
    } finally {
      stub.restore();
    }
  });
});

describe("SSRF resolveHost", () => {
  test("a hostname resolving to private space is rejected before any fetch", async () => {
    const stub = stubFetch(site(1));
    try {
      const { demo } = makeDemo({}, { resolveHost: async () => ["10.0.0.1"] });
      const res = await demo.fetch(request("/graph/v1?url=https://public.example"));
      expect(res.status).toBe(400);
      expect(stub.calls.length).toBe(0);
    } finally {
      stub.restore();
    }
  });

  test("a public resolution proceeds, and a resolver error is a rejection", async () => {
    const stub = stubFetch(site(1));
    try {
      const publicDemo = makeDemo({}, { resolveHost: async () => ["93.184.216.34"] }).demo;
      expect((await publicDemo.fetch(request("/graph/v1?url=https://public.example"))).status).toBe(200);

      const failing = makeDemo({}, {
        resolveHost: async () => {
          throw new Error("dns down");
        },
      }).demo;
      expect((await failing.fetch(request("/graph/v1?url=https://other.example"))).status).toBe(400);
    } finally {
      stub.restore();
    }
  });
});
