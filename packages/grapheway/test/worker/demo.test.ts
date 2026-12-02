import { describe, expect, test } from "bun:test";
import worker from "../../../../deploy/cloudflare-worker/src/index.ts";
import * as demoModule from "../../../../deploy/cloudflare-worker/src/index.ts";
import { GRAPHEWAY_VERSION } from "../../src/core/index.ts";

// Named through the namespace so a missing export fails its own tests, not
// the whole file, while the fix is red.
const { isSafeUrl, checkRateLimit, rateMapSize } = demoModule;

// ── Hosted demo: version, manifest, rate scope, SSRF guard (BUG-07/08/10) ──

function request(path: string, init: RequestInit = {}): Request {
  return new Request(`https://demo.example${path}`, init);
}

function ipHeader(last: number): Record<string, string> {
  return { "cf-connecting-ip": `203.0.113.${last}` };
}

describe("BUG-08 — the demo reports the release and a real manifest", () => {
  test("discovery uses GRAPHEWAY_VERSION and points at /agent", async () => {
    const res = await worker.fetch(request("/.well-known/agent"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.protocol).toBe("grapheway");
    expect(body.version).toBe(GRAPHEWAY_VERSION);
    expect(body.url).toBe("https://demo.example");
    expect(body.endpoints.manifest).toBe("https://demo.example/agent");
  });

  test("health reports the same version and the manifest route", async () => {
    const res = await worker.fetch(request("/health"));
    const body = (await res.json()) as any;
    expect(body.version).toBe(GRAPHEWAY_VERSION);
    expect(body.manifest).toBe("/agent");
  });

  test("/agent serves a manifest-shaped body with annotated actions", async () => {
    const res = await worker.fetch(request("/agent"));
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
    const headers = ipHeader(10);
    for (let i = 0; i < 30; i++) {
      const res = await worker.fetch(request("/graph/v1?url=http://127.0.0.1", { headers }));
      // The rate check runs first; the unsafe URL is then rejected without a crawl.
      expect(res.status).toBe(400);
    }
    const limited = await worker.fetch(request("/graph/v1?url=http://127.0.0.1", { headers }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(limited.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("/mcp uses the same budget", async () => {
    const headers = { ...ipHeader(11), "content-type": "application/json" };
    for (let i = 0; i < 30; i++) {
      const res = await worker.fetch(
        request("/mcp?url=https://example.com", { method: "POST", headers, body: "{" }),
      );
      expect(res.status).toBe(400); // parse error, no crawl
    }
    const limited = await worker.fetch(
      request("/mcp?url=https://example.com", { method: "POST", headers, body: "{}" }),
    );
    expect(limited.status).toBe(429);
  });

  test("health and OPTIONS are not rate-limited", async () => {
    for (let i = 0; i < 40; i++) {
      const res = await worker.fetch(request("/health"));
      expect(res.status).toBe(200);
    }
    const options = await worker.fetch(request("/mcp", { method: "OPTIONS" }));
    expect(options.status).toBe(204);
  });

  test("the per-IP map stays bounded", () => {
    for (let i = 0; i < 5_100; i++) {
      checkRateLimit(`198.51.${Math.floor(i / 250)}.${i % 250}`);
    }
    expect(rateMapSize()).toBeLessThanOrEqual(5_000);
  });
});

describe("BUG-13 — no graph of nothing", () => {
  test("/graph/v1 returns 502 with a named reason when the crawl fetched no page", async () => {
    const res = await worker.fetch(
      request("/graph/v1?url=https://no-such-host-grapheway.invalid", { headers: ipHeader(13) }),
    );
    expect(res.status).toBe(502);
    const body = (await res.json()) as any;
    expect(String(body.error)).toMatch(/no pages/i);
    expect(String(body.error)).toContain("no-such-host-grapheway.invalid");
  }, 20_000);

  test("/mcp returns the same 502 instead of a generic 500", async () => {
    const res = await worker.fetch(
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
  }, 20_000);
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
    const graph = await worker.fetch(request("/graph/v1?url=http://127.0.0.1"));
    expect(graph.status).toBe(400);
    const mcp = await worker.fetch(
      request("/mcp?url=http://127.0.0.1", {
        method: "POST",
        headers: { ...ipHeader(12), "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(mcp.status).toBe(400);
  });
});
