import { describe, expect, test } from "bun:test";
import {
  createHostedDemo,
  createMemoryStore,
  dayWindow,
  demoNegativeKey,
  type DemoAdapter,
  type DemoStore,
} from "../../../../deploy/demo-core/src/index.ts";

// ── Step 28 adversarial QA (hermetic, no live probing) ──
//
// Every test runs on a fake site, a fake clock and an in-process or counting
// store. Where a test pins the current behaviour of an accepted wart it says
// so; where a test is red-first it fails against the bug it demonstrates.

const START = Date.UTC(2026, 11, 3, 12, 0, 0);

function request(path: string, init: RequestInit = {}): Request {
  return new Request(`https://demo.example${path}`, init);
}

function htmlPage(title: string, links: string[] = []): string {
  return [
    "<!doctype html><html><head>",
    `<title>${title}</title>`,
    "</head><body>",
    `<h1>${title}</h1>`,
    ...links.map((href) => `<a href="${href}">${href}</a>`),
    "</body></html>",
  ].join("");
}

type FakeSite = (url: URL, init?: RequestInit) => Response | Promise<Response>;

function site(pageCount = 8, delayMs = 0): FakeSite {
  return async (url, init) => {
    if (delayMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs);
        init?.signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(new DOMException("aborted", "AbortError"));
          },
          { once: true },
        );
      });
    }
    const path = url.pathname;
    if (path === "/robots.txt") return new Response("User-agent: *\nAllow: /\n");
    if (path === "/") {
      return new Response(
        htmlPage("Home", Array.from({ length: pageCount }, (_, i) => `/p${i + 1}`)),
        { headers: { "content-type": "text/html" } },
      );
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
    pageRequests: () =>
      calls.filter((href) => {
        const path = new URL(href).pathname;
        return path === "/" || /^\/p\d+$/.test(path);
      }),
  };
}

interface Harness {
  demo: { fetch(request: Request): Promise<Response> };
  store: DemoStore;
  now: number;
  advance(ms: number): void;
}

function makeHarness(overrides: Partial<DemoAdapter> = {}, store?: DemoStore): Harness {
  let now = START;
  const memory = store ?? createMemoryStore();
  const demo = createHostedDemo({
    name: "qa-host",
    origin: "https://demo.example",
    clientIp: (req) => req.headers.get("x-test-ip") ?? "203.0.113.1",
    clock: () => now,
    store: memory,
    ...overrides,
  });
  return {
    demo,
    store: memory,
    get now() {
      return now;
    },
    set now(_value: number) {
      now = _value;
    },
    advance: (ms: number) => {
      now += ms;
    },
  } as Harness;
}

// ── Budget: refunds ──

describe("QA: page-slot refunds", () => {
  test("unused page slots are refunded: a small crawl is charged what it landed, not the 8 it reserved", async () => {
    const stub = stubFetch(site(3));
    try {
      const h = makeHarness();
      const res = await h.demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(res.status).toBe(200);
      const day = dayWindow(h.now).key;
      const charged = Number(h.store.get(`budget:pages:${day}`, h.now) ?? 0);
      // 4 unique pages land (root + p1..p3). The crawl makes exactly 4 page
      // fetches: a subpage's link back to "/" maps to the already-fetched
      // canonical root (BUG-20), so no slot is wasted on a duplicate fetch.
      expect(charged).toBe(4);
      expect(stub.pageRequests().length).toBe(4);
    } finally {
      stub.restore();
    }
  });

  test("refunds keep small daily budgets usable until they are truly spent", async () => {
    const stub = stubFetch(site(3));
    try {
      const h = makeHarness({ budget: { dailyPages: 8 } });
      // Without the refund, crawl 1 would charge all 8 reserved slots and
      // crawl 2 would be refused. With it, both 4-page crawls fit.
      const first = await h.demo.fetch(request("/graph/v1?url=https://site1.example"));
      expect(first.status).toBe(200);
      const second = await h.demo.fetch(request("/graph/v1?url=https://site2.example"));
      expect(second.status).toBe(200);
      const day = dayWindow(h.now).key;
      expect(Number(h.store.get(`budget:pages:${day}`, h.now) ?? 0)).toBe(8);
      const refused = await h.demo.fetch(request("/graph/v1?url=https://site3.example"));
      expect(refused.status).toBe(503);
      expect(refused.headers.get("retry-after")).toMatch(/^\d+$/);
    } finally {
      stub.restore();
    }
  });
});

// ── Budget: the reserve race (BUG-18, red-first) ──

describe("QA: concurrent reserve race (BUG-18)", () => {
  test("two concurrent targets cannot both spend the last page slots", async () => {
    const stub = stubFetch(site(8));
    try {
      const h = makeHarness({ budget: { dailyPages: 9 } });
      const [a, b] = await Promise.all([
        h.demo.fetch(request("/graph/v1?url=https://site.example")),
        h.demo.fetch(request("/graph/v1?url=https://other.example")),
      ]);
      const statuses = [a.status, b.status];
      const day = dayWindow(h.now).key;
      const charged = Number(h.store.get(`budget:pages:${day}`, h.now) ?? 0);
      const fetched = stub.pageRequests().length;
      // The design claim (handler.ts: "reserve before the crawl so two
      // concurrent targets cannot both spend the last page slot"): the charge
      // must not exceed the day budget and must cover every page actually
      // fetched. A stale read before a single incr lets both crawls reserve 8
      // on a 9-page budget; fixed, the write is atomic and the loser gets the
      // one slot that is left.
      expect(charged).toBeLessThanOrEqual(9);
      expect(charged).toBe(fetched);
      expect(statuses).toContain(200);
    } finally {
      stub.restore();
    }
  });
});

// ── Budget: single-flight under a slow store ──

describe("QA: single-flight with an async store", () => {
  test("ten concurrent identical requests cause one crawl even when the store awaits", async () => {
    const stub = stubFetch(site(3));
    const original = globalThis.fetch;
    try {
      let now = START;
      const map = new Map<string, { value: unknown; expiresAt: number }>();
      const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 5));
      const createGet = (key: string, t: number): unknown => {
        const e = map.get(key);
        if (!e) return undefined;
        if (e.expiresAt <= t) {
          map.delete(key);
          return undefined;
        }
        return e.value;
      };
      const createSet = (key: string, value: unknown, expiresAt: number, t: number): void => {
        map.set(key, { value, expiresAt });
        void t;
      };
      const createIncr = (key: string, amount: number, t: number, expiresAt: number): number => {
        const e = map.get(key);
        if (!e || e.expiresAt <= t) {
          map.set(key, { value: amount, expiresAt });
          return amount;
        }
        const next = Number(e.value) + amount;
        e.value = next;
        return next;
      };
      // A fully asynchronous store with no cast: DemoStore must accept promises
      // and the core must await them (BUG-21).
      const slow: DemoStore = {
        get: async (key, t) => {
          await wait();
          return createGet(key, t);
        },
        set: async (key, value, expiresAt, t) => {
          await wait();
          createSet(key, value, expiresAt, t);
        },
        delete: async (key) => {
          await wait();
          map.delete(key);
        },
        incr: async (key, amount, t, expiresAt) => {
          await wait();
          return createIncr(key, amount, t, expiresAt);
        },
      };
      const demo = createHostedDemo({
        name: "qa-host",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.9",
        clock: () => now,
        store: slow,
      });
      const results = await Promise.all(
        Array.from({ length: 10 }, () => demo.fetch(request("/graph/v1?url=https://site.example"))),
      );
      for (const res of results) expect(res.status).toBe(200);
      // One crawl: robots.txt is fetched exactly once per crawl, so its count
      // is the single-flight signal.
      const crawlCount = stub.calls.filter((href) => new URL(href).pathname === "/robots.txt").length;
      expect(crawlCount).toBe(1);
    } finally {
      globalThis.fetch = original;
      stub.restore();
    }
  });
});

// ── Kill switch: every route, exhaustively ──

describe("QA: kill switch covers every route", () => {
  test("all routes return 503 with retry-after while disabled", async () => {
    const h = makeHarness({ disabled: true });
    const routes: Array<[string, RequestInit]> = [
      ["/", {}],
      ["/health", {}],
      ["/.well-known/agent", {}],
      ["/agent", {}],
      ["/graph/v1?url=https://site.example", {}],
      ["/graph/v1/node?url=https://site.example&id=x", {}],
      ["/mcp?url=https://site.example", {}],
      ["/mcp?url=https://site.example", { method: "OPTIONS" }],
      ["/mcp?url=https://site.example", { method: "POST", body: "{}" }],
      ["/no-such-route", {}],
    ];
    for (const [path, init] of routes) {
      const res = await h.demo.fetch(request(path, init));
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toBe("3600");
      const body = (await res.json()) as { error?: string };
      expect(String(body.error)).toMatch(/disabled/i);
    }
  });
});

// ── Adapter purity: the core reads only the adapter ──

describe("QA: adapter purity — clock, IP, origin, store are swappable", () => {
  test("the core never reads the wall clock: Date.now throwing still serves a crawl, a cache hit and expiry", async () => {
    const stub = stubFetch(site(1));
    const originalDateNow = Date.now;
    // Any accidental Date.now read in the core blows up instead of silently
    // mixing wall time into fake-clock expiry maths.
    (Date as unknown as { now(): number }).now = () => {
      throw new Error("core must use the adapter clock");
    };
    try {
      const h = makeHarness();
      const first = await h.demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(first.status).toBe(200);
      h.advance(9 * 60 * 1000); // still cached
      const hit = await h.demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(hit.status).toBe(200);
      const crawlCalls = stub.pageRequests().length;
      h.advance(60 * 1000); // past the 10-minute TTL
      const expired = await h.demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(expired.status).toBe(200);
      expect(stub.pageRequests().length).toBeGreaterThan(crawlCalls);
    } finally {
      (Date as unknown as { now(): number }).now = originalDateNow;
      stub.restore();
    }
  });

  test("two instances with different origins, IPs and stores share nothing", async () => {
    const stub = stubFetch(site(3));
    try {
      const storeA = createMemoryStore();
      const storeB = createMemoryStore();
      let now = START;
      const a = createHostedDemo({
        name: "host-a",
        origin: "https://a.example/",
        clientIp: (req) => req.headers.get("x-a-ip") ?? "",
        clock: () => now,
        store: storeA,
      });
      const b = createHostedDemo({
        name: "host-b",
        origin: "https://b.example",
        clientIp: (req) => req.headers.get("x-b-ip") ?? "",
        clock: () => now,
        store: storeB,
      });

      const discoveryA = (await (await a.fetch(request("/.well-known/agent"))).json()) as {
        url: string;
      };
      const discoveryB = (await (await b.fetch(request("/.well-known/agent"))).json()) as {
        url: string;
      };
      expect(discoveryA.url).toBe("https://a.example");
      expect(discoveryB.url).toBe("https://b.example");

      // Separate caches: instance B must crawl again.
      const crawlA = stub.pageRequests().length;
      await a.fetch(request("/graph/v1?url=https://site.example", { headers: { "x-a-ip": "1" } }));
      const afterA = stub.pageRequests().length;
      expect(afterA).toBeGreaterThan(crawlA);
      await b.fetch(request("/graph/v1?url=https://site.example", { headers: { "x-b-ip": "2" } }));
      const afterB = stub.pageRequests().length;
      expect(afterB).toBe(afterA * 2);

      // Separate rate buckets: 30 from one IP do not touch the other's.
      for (let i = 0; i < 30; i++) {
        await a.fetch(request("/graph/v1?url=http://127.0.0.1", { headers: { "x-a-ip": "1" } }));
      }
      const limited = await a.fetch(
        request("/graph/v1?url=http://127.0.0.1", { headers: { "x-a-ip": "1" } }),
      );
      expect(limited.status).toBe(429);
      const otherIp = await b.fetch(
        request("/graph/v1?url=http://127.0.0.1", { headers: { "x-b-ip": "2" } }),
      );
      expect(otherIp.status).toBe(400); // allowed, just an unsafe target
    } finally {
      stub.restore();
    }
  });
});

// ── Fail-closed: store throws after a successful crawl ──

describe("QA: store throw mid-crawl", () => {
  test("a store throw during snapshot caching is a 503, never a partial 200", async () => {
    const stub = stubFetch(site(3));
    try {
      let now = START;
      const map = new Map<string, { value: unknown; expiresAt: number }>();
      let sets = 0;
      const failing: DemoStore = {
        get: (key, t) => {
          const e = map.get(key);
          if (!e) return undefined;
          if (e.expiresAt <= t) {
            map.delete(key);
            return undefined;
          }
          return e.value;
        },
        set: (key, value, expiresAt, t) => {
          sets++;
          // Budget counters fit; the snapshot write fails. Page bodies are
          // instance-local now, so they never reach a shared store.
          if (key.startsWith("cache:") && key !== "cache:index") {
            throw new Error("kv write failed");
          }
          map.set(key, { value, expiresAt });
          void t;
        },
        delete: (key) => {
          map.delete(key);
        },
        incr: (key, amount, t, expiresAt) => {
          const e = map.get(key);
          if (!e || e.expiresAt <= t) {
            map.set(key, { value: amount, expiresAt });
            return amount;
          }
          const next = Number(e.value) + amount;
          e.value = next;
          return next;
        },
      };
      const demo = createHostedDemo({
        name: "qa-host",
        origin: "https://demo.example",
        clientIp: () => "203.0.113.5",
        clock: () => now,
        store: failing,
      });
      const res = await demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
      // Nothing was cached as a success.
      const snapshot = map.get(`cache:https://site.example`);
      expect(snapshot).toBeUndefined();
    } finally {
      stub.restore();
    }
  });
});

// ── Single root fetch and node (BUG-20) ──

describe("QA: single root fetch and node (BUG-20)", () => {
  test("a subpage linking back to / fetches the root once and keeps one root node", async () => {
    const stub = stubFetch(site(3));
    try {
      const h = makeHarness();
      const res = await h.demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(res.status).toBe(200);
      // Every subpage links back to "/". The crawler canonicalizes the root
      // path, so the home link maps to the already-queued root instead of a
      // second `origin/` entry: one fetch, one page slot, one root node.
      const rootFetches = stub.calls.filter((href) => {
        const url = new URL(href);
        return url.pathname === "/" && url.origin === "https://site.example";
      }).length;
      expect(rootFetches).toBe(1);
      const snapshot = h.store.get(`cache:https://site.example`, h.now) as {
        graph: { nodes: Array<{ id: string }> };
      };
      const rootIds = snapshot.graph.nodes
        .map((n) => n.id)
        .filter((id) => id === "https://site.example" || id === "https://site.example/");
      expect(rootIds).toEqual(["https://site.example"]);
    } finally {
      stub.restore();
    }
  });
});

// ── Deadline refusal contract (BUG-19) ──

describe("QA: deadline refusal contract (BUG-19)", () => {
  test("the deadline 503 retry-after and the next response agree; no negative cache", async () => {
    // Robots and OpenAPI probes answer at once; only the pages are slow, so the
    // crawl reaches a page fetch before the 50 ms deadline.
    const slowPages: FakeSite = async (url, init) => {
      const path = url.pathname;
      if (path === "/robots.txt") return new Response("User-agent: *\nAllow: /\n");
      if (path !== "/" && !/^\/p\d+$/.test(path)) return new Response("", { status: 404 });
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, 200);
        init?.signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(new DOMException("aborted", "AbortError"));
          },
          { once: true },
        );
      });
      return new Response(htmlPage("Home", ["/p1"]), { headers: { "content-type": "text/html" } });
    };
    const stub = stubFetch(slowPages);
    try {
      const h = makeHarness({ budget: { crawlDeadlineMs: 50, negativeTtlMs: 60_000 } });
      const first = await h.demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(first.status).toBe(503);
      const retryAfter = first.headers.get("retry-after");
      expect(retryAfter).toMatch(/^\d+$/);
      const fetchesAfterFirst = stub.pageRequests().length;
      // A deadline is a refusal, not a site that fetched nothing: it must not
      // write a negative-cache entry, so `retry-after` promises a real retry.
      expect(h.store.get(demoNegativeKey("https://site.example"), h.now)).toBeUndefined();

      h.advance((Number(retryAfter) + 1) * 1000);
      const retry = await h.demo.fetch(request("/graph/v1?url=https://site.example"));
      // The retry actually runs (a new fetch, not a cached 502) and reaches the
      // same honest 503 while the site is still slow.
      expect(retry.status).toBe(503);
      expect(retry.headers.get("retry-after")).toBe(retryAfter);
      expect(stub.pageRequests().length).toBeGreaterThan(fetchesAfterFirst);
    } finally {
      stub.restore();
    }
  });
});

// ── Negative-cache respellings (BUG-31) ──

describe("QA: negative-cache respellings (BUG-31)", () => {
  test("a trailing dot or an empty query cannot force a new crawl inside 60 s", async () => {
    const failing: FakeSite = async (url) => {
      const path = url.pathname;
      if (path === "/robots.txt") return new Response("User-agent: *\nAllow: /\n");
      return new Response("boom", { status: 500 });
    };
    const stub = stubFetch(failing);
    try {
      const h = makeHarness();
      const first = await h.demo.fetch(request("/graph/v1?url=https://site.example"));
      expect(first.status).toBe(502);
      const afterFirst = stub.pageRequests().length;
      expect(afterFirst).toBeGreaterThan(0);

      for (const variant of [
        "https://site.example.",
        "https://site.example?",
        "https://site.example/?",
      ]) {
        const res = await h.demo.fetch(
          request(`/graph/v1?url=${encodeURIComponent(variant)}`),
        );
        expect(res.status, variant).toBe(502);
        expect(stub.pageRequests().length, variant).toBe(afterFirst);
      }
    } finally {
      stub.restore();
    }
  });
});

// ── Parity extras the 17-test oracle does not pin ──

describe("QA: parity extras", () => {
  test("unknown route is the same 404 with the routes list", async () => {
    const h = makeHarness();
    const res = await h.demo.fetch(request("/definitely-not-a-route"));
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string; routes: string[]; install: string };
    expect(body.error).toBe("Not found");
    expect(body.routes).toEqual([
      "/",
      "/health",
      "/.well-known/agent",
      "/agent",
      "/graph?url=<site>",
      "/graph/v1?url=<site>",
      "/graph/v1/graph?url=<site>",
      "/graph/v1/node?url=<site>&id=<node-id>",
      "/graph/v1/edges?url=<site>&id=<node-id>",
      "/graph/v1/search?url=<site>&q=<query>",
      "/graph/v1/path?url=<site>&from=<id>&to=<id>",
      "/agent/info?url=<site>",
      "/mcp?url=<site>",
    ]);
    expect(body.install).toBe("npx grapheway init");
  });

  test("/mcp without a target is the same 400 usage body; wrong method is 405", async () => {
    const h = makeHarness();
    const missing = await h.demo.fetch(request("/mcp"));
    expect(missing.status).toBe(400);
    const missingBody = (await missing.json()) as { error: string; usage: string };
    expect(missingBody.error).toBe("Missing target URL");
    expect(missingBody.usage).toBe("POST /mcp?url=https://docs.example.com");

    h.advance(1); // separate rate bucket not needed; both 400/405 share the budget
    const wrongMethod = await h.demo.fetch(
      request("/mcp?url=https://site.example", { method: "DELETE" }),
    );
    expect(wrongMethod.status).toBe(405);
    expect(await wrongMethod.text()).toBe("Method Not Allowed");
  });

  test("GET /mcp is the SSE endpoint event pinned to the adapter origin", async () => {
    const h = makeHarness({ origin: "https://pinned.example" });
    const res = await h.demo.fetch(request("/mcp?url=https://site.example", { method: "GET" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const body = await res.text();
    expect(body).toContain("event: endpoint");
    expect(body).toContain('"url":"https://pinned.example/mcp?url=');
  });

  test("OPTIONS answers 204 with CORS while enabled, and is not rate-limited", async () => {
    const h = makeHarness();
    for (let i = 0; i < 40; i++) {
      const res = await h.demo.fetch(request("/mcp", { method: "OPTIONS" }));
      expect(res.status).toBe(204);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
      expect(res.headers.get("access-control-allow-methods")).toBe("GET, POST, OPTIONS");
    }
  });

  test("/health and /.well-known/agent are not rate-limited", async () => {
    const h = makeHarness();
    for (let i = 0; i < 40; i++) {
      expect((await h.demo.fetch(request("/health"))).status).toBe(200);
      expect((await h.demo.fetch(request("/.well-known/agent"))).status).toBe(200);
    }
  });
});

// ── Entry: no behaviour, env only at setup ──

describe("QA: Worker entry shape", () => {
  test("the entry wires env once per isolate and carries no route logic", async () => {
    const source = await Bun.file("deploy/cloudflare-worker/src/index.ts").text();
    const lines = source.trim().split("\n").length;
    expect(lines).toBeLessThanOrEqual(40);
    expect(lines).toBe(26);
    expect(source).toContain("if (!demo)");
    expect(source).toContain("cloudflareAdapter(env, ctx)");
    // No env parsing, budget names or route behaviour in the entry.
    expect(source).not.toMatch(/GRAPHEWAY_/);
    expect(source).not.toMatch(/graph\/v1|\/mcp|\/health/);
  });
});
