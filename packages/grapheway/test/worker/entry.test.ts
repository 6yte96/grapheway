import { describe, expect, test } from "bun:test";
import worker from "../../../../deploy/cloudflare-worker/src/index.ts";
import { cloudflareAdapter } from "../../../../deploy/cloudflare-worker/src/env.ts";
import { createHostedDemo } from "../../../../deploy/demo-core/src/index.ts";

// ── Cloudflare env mapping + the thin entry ──
//
// No staging route exists for 0.4.0, so the kill switch and the env contract
// are proved with a fake environment here.

function health(): Request {
  return new Request("https://demo.example/health");
}

describe("Cloudflare env → adapter", () => {
  test("defaults: the current workers.dev origin and the approved budget", () => {
    const adapter = cloudflareAdapter({});
    expect(adapter.name).toBe("cloudflare-worker");
    expect(adapter.origin).toContain("grapheway-mcp.");
    expect(adapter.origin.endsWith(".workers.dev")).toBe(true);
    expect(adapter.budget).toEqual({ dailyCrawls: 300, dailyPages: 2_400, isolateCrawls: 20 });
    expect(adapter.disabled).toBe(false);
    expect(typeof adapter.clock?.()).toBe("number");
  });

  test("env overrides the origin and the budget, and parses the kill switch", () => {
    const adapter = cloudflareAdapter({
      GRAPHEWAY_DEMO_ORIGIN: "https://mcp.grapheway.6yte96.me",
      GRAPHEWAY_DEMO_DAILY_CRAWLS: "12",
      GRAPHEWAY_DEMO_DAILY_PAGES: "96",
      GRAPHEWAY_DEMO_ISOLATE_CRAWLS: "3",
      GRAPHEWAY_DEMO_DISABLED: "true",
    });
    expect(adapter.origin).toBe("https://mcp.grapheway.6yte96.me");
    expect(adapter.budget).toEqual({ dailyCrawls: 12, dailyPages: 96, isolateCrawls: 3 });
    expect(adapter.disabled).toBe(true);
  });

  test("bad numeric env falls back to the defaults instead of disabling the budget", () => {
    const adapter = cloudflareAdapter({
      GRAPHEWAY_DEMO_DAILY_CRAWLS: "zero",
      GRAPHEWAY_DEMO_DAILY_PAGES: "-1",
    });
    expect(adapter.budget).toEqual({ dailyCrawls: 300, dailyPages: 2_400, isolateCrawls: 20 });
  });

  test("client IP comes from the host header, with one shared bucket when absent", () => {
    const adapter = cloudflareAdapter({});
    const withHeader = new Request("https://demo.example/", {
      headers: { "cf-connecting-ip": "203.0.113.7" },
    });
    expect(adapter.clientIp(withHeader)).toBe("203.0.113.7");
    expect(adapter.clientIp(new Request("https://demo.example/"))).toBe("unknown");
  });

  test("waitUntil is wired to the host context", () => {
    const seen: Promise<unknown>[] = [];
    const adapter = cloudflareAdapter({}, { waitUntil: (promise) => seen.push(promise) });
    const promise = Promise.resolve(1);
    adapter.waitUntil?.(promise);
    expect(seen).toEqual([promise]);
  });

  test("a fake disabled env turns the demo into a 503 with retry-after", async () => {
    const demo = createHostedDemo(cloudflareAdapter({ GRAPHEWAY_DEMO_DISABLED: "1" }));
    const res = await demo.fetch(health());
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("3600");
    const body = (await res.json()) as any;
    expect(String(body.error)).toMatch(/disabled/i);
  });
});

describe("the Worker entry", () => {
  test("serves the pinned env origin through the core", async () => {
    const res = await worker.fetch(
      new Request("https://demo.example/.well-known/agent"),
      { GRAPHEWAY_DEMO_ORIGIN: "https://pinned.example" },
      { waitUntil: () => {} },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.url).toBe("https://pinned.example");
    expect(body.endpoints.manifest).toBe("https://pinned.example/agent");
  });
});
