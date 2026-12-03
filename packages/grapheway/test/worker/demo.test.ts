import { describe, expect, test } from "bun:test";
import {
  createHostedDemo,
  createMemoryStore,
  isSafeUrl,
  type DemoAdapter,
} from "../../../../deploy/demo-core/src/index.ts";
import { GRAPHEWAY_VERSION } from "../../src/core/index.ts";

// ── Hosted demo parity oracle (0.3.2 assertions, fake host adapter) ──
//
// The 12 assertions below are unchanged from the 0.3.2 Worker suite. They now
// run against the core with a fake client IP, a fake clock and an in-process
// store, which is the same contract every host entry must satisfy.

function request(path: string, init: RequestInit = {}): Request {
  return new Request(`https://demo.example${path}`, init);
}

function ipHeader(last: number): Record<string, string> {
  return { "x-test-ip": `203.0.113.${last}` };
}

/** A dead host: every fetch fails, as a real dead target does. */
function stubDeadFetch(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("network error (DNS or connection failed)");
  }) as unknown as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

function makeDemo(overrides: Partial<DemoAdapter> = {}) {
  let now = 1_700_000_000_000;
  const store = createMemoryStore();
  const demo = createHostedDemo({
    name: "test-host",
    origin: "https://demo.example",
    clientIp: (req) => req.headers.get("x-test-ip") ?? "unknown",
    clock: () => now,
    store,
    ...overrides,
  });
  return {
    demo,
    store,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("BUG-08 — the demo reports the release and a real manifest", () => {
  test("discovery uses GRAPHEWAY_VERSION and points at /agent", async () => {
    const { demo } = makeDemo();
    const res = await demo.fetch(request("/.well-known/agent"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.protocol).toBe("grapheway");
    expect(body.version).toBe(GRAPHEWAY_VERSION);
    expect(body.url).toBe("https://demo.example");
    expect(body.endpoints.manifest).toBe("https://demo.example/agent");
  });

  test("health reports the same version and the manifest route", async () => {
    const { demo } = makeDemo();
    const res = await demo.fetch(request("/health"));
    const body = (await res.json()) as any;
    expect(body.version).toBe(GRAPHEWAY_VERSION);
    expect(body.manifest).toBe("/agent");
  });

  test("/agent serves a manifest-shaped body with annotated actions", async () => {
    const { demo } = makeDemo();
    const res = await demo.fetch(request("/agent"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.site.name).toBe("Grapheway Hosted MCP");
    expect(body.endpoints.manifest).toBe("https://demo.example/agent");
    expect(body.endpoints.mcp).toBe("https://demo.example/mcp");
    expect(Array.isArray(body.sections)).toBe(true);
    expect(Array.isArray(body.actions)).toBe(true);
    expect(body.actions.length).toBeGreaterThan(0);
    expect(body.actions.every((action: any) => action.annotations && typeof action.annotations === "object")).toBe(true);
  });
});

describe("BUG-07 — every expensive route shares one per-IP budget", () => {
  test("31 calls to /graph/v1 from one IP: 30 pass the guard, then 429 with retry-after", async () => {
    const { demo } = makeDemo();
    const headers = ipHeader(10);
    for (let i = 0; i < 30; i++) {
      const res = await demo.fetch(request("/graph/v1?url=http://127.0.0.1", { headers }));
      // The rate check runs first; the unsafe URL is then rejected without a crawl.
      expect(res.status).toBe(400);
    }
    const limited = await demo.fetch(request("/graph/v1?url=http://127.0.0.1", { headers }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(limited.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("/mcp uses the same budget", async () => {
    const { demo } = makeDemo();
    const headers = { ...ipHeader(11), "content-type": "application/json" };
    for (let i = 0; i < 30; i++) {
      const res = await demo.fetch(
        request("/mcp?url=https://example.com", { method: "POST", headers, body: "{" }),
      );
      expect(res.status).toBe(400); // parse error, no crawl
    }
    const limited = await demo.fetch(
      request("/mcp?url=https://example.com", { method: "POST", headers, body: "{}" }),
    );
    expect(limited.status).toBe(429);
  });

  test("health and OPTIONS are not rate-limited", async () => {
    const { demo } = makeDemo();
    for (let i = 0; i < 40; i++) {
      const res = await demo.fetch(request("/health"));
      expect(res.status).toBe(200);
    }
    const options = await demo.fetch(request("/mcp", { method: "OPTIONS" }));
    expect(options.status).toBe(204);
  });

  test("the per-IP map stays bounded", async () => {
    const { demo, store } = makeDemo();
    for (let i = 0; i < 5_100; i++) {
      const res = await demo.fetch(
        request("/graph/v1?url=http://127.0.0.1", {
          headers: { "x-test-ip": `198.51.${Math.floor(i / 250)}.${i % 250}` },
        }),
      );
      expect(res.status).toBe(400);
    }
    expect(store.size).toBeLessThanOrEqual(5_000);
  });
});

describe("BUG-13 — no graph of nothing", () => {
  test("/graph/v1 returns 502 with a named reason when the crawl fetched no page", async () => {
    const restore = stubDeadFetch();
    try {
      const { demo } = makeDemo();
      const res = await demo.fetch(
        request("/graph/v1?url=https://no-such-host-grapheway.invalid", { headers: ipHeader(13) }),
      );
      expect(res.status).toBe(502);
      const body = (await res.json()) as any;
      expect(String(body.error)).toMatch(/no pages/i);
      expect(String(body.error)).toContain("no-such-host-grapheway.invalid");
    } finally {
      restore();
    }
  }, 20_000);

  test("/mcp returns the same 502 instead of a generic 500", async () => {
    const restore = stubDeadFetch();
    try {
      const { demo } = makeDemo();
      const res = await demo.fetch(
      request("/mcp?url=https://no-such-host-grapheway.invalid", {
        method: "POST",
        headers: { ...ipHeader(14), "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } },
        }),
      }),
    );
      expect(res.status).toBe(502);
      const body = (await res.json()) as any;
      expect(String(body.error)).toMatch(/no pages/i);
    } finally {
      restore();
    }
  }, 20_000);
});

describe("markdown parity — a cached crawl still answers get_page", () => {
  test("page bodies come from the crawl cache, not a second fetch", async () => {
    const site = (url: URL) => {
      if (url.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /\n");
      const path = url.pathname;
      const title = path === "/" ? "Home" : `Page ${path.replace("/p", "")}`;
      const links = path === "/" ? '<a href="/p1">p1</a><a href="/p2">p2</a>' : '<a href="/">home</a>';
      return new Response(`<html><head><title>${title}</title></head><body><h1>${title}</h1>${links}</body></html>`, {
        headers: { "content-type": "text/html" },
      });
    };
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request) => site(new URL(String(input)))) as unknown as typeof fetch;
    try {
      const { demo } = makeDemo();
      expect((await demo.fetch(request("/graph/v1?url=https://site.example"))).status).toBe(200);

      // The site goes away after the crawl. The cached bodies must still serve.
      globalThis.fetch = (async () => {
        throw new Error("site is down");
      }) as unknown as typeof fetch;

      const res = await demo.fetch(
        request("/mcp?url=https://site.example", {
          method: "POST",
          headers: { "content-type": "application/json", "x-test-ip": "203.0.113.30" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 9,
            method: "tools/call",
            params: { name: "get_page", arguments: { url: "https://site.example/p1" } },
          }),
        }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.result.isError).toBe(false);
      expect(String(body.result.content[0].text)).toContain("Page 1");
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("BUG-10 — SSRF guard", () => {
  test("rejects loopback, private, metadata and non-http(s) targets", () => {
    const blocked = [
      "http://localhost:8080",
      "http://127.0.0.1",
      "http://2130706433",
      "http://0x7f.0.0.1",
      "http://[::1]",
      "http://[::ffff:127.0.0.1]",
      "http://169.254.169.254",
      "http://10.0.0.1",
      "http://172.16.0.1",
      "http://192.168.1.1",
      "http://100.64.0.1",
      "http://[fc00::1]",
      "http://[fe80::1]",
      "ftp://example.com",
      "http://user:pass@example.com",
    ];
    for (const url of blocked) {
      expect(isSafeUrl(url)).toBe(false);
    }
  });

  test("accepts public http(s) targets", () => {
    for (const url of ["https://expressjs.com", "http://example.com/docs", "https://93.184.216.34/"]) {
      expect(isSafeUrl(url)).toBe(true);
    }
  });

  test("an unsafe target is rejected before any crawl on both routes", async () => {
    const { demo } = makeDemo();
    const graph = await demo.fetch(request("/graph/v1?url=http://127.0.0.1"));
    expect(graph.status).toBe(400);
    const mcp = await demo.fetch(
      request("/mcp?url=http://127.0.0.1", {
        method: "POST",
        headers: { ...ipHeader(12), "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(mcp.status).toBe(400);
  });
});
