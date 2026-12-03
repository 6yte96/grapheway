import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_BUDGET } from "../../../../deploy/demo-core/src/index.ts";

const ROOT = join(import.meta.dir, "../../../..");
const CORE = join(ROOT, "deploy/demo-core/src");

describe("ADR-003 budget defaults", () => {
  test("the core carries the approved Free-plan values", () => {
    expect(DEFAULT_BUDGET).toEqual({
      dailyCrawls: 300,
      dailyPages: 2_400,
      isolateCrawls: 20,
      pagesPerCrawl: 8,
      maxDepth: 2,
      concurrency: 3,
      fetchTimeoutMs: 8_000,
      crawlDeadlineMs: 15_000,
      negativeTtlMs: 60_000,
      cacheTtlMs: 600_000,
      cacheEntries: 40,
      rateLimit: 30,
      rateWindowMs: 60_000,
      rateEntries: 5_000,
    });
  });

  test("the 0.3.2 12-page crawl is now an 8-page crawl", () => {
    expect(DEFAULT_BUDGET.pagesPerCrawl).toBe(8);
  });
});

describe("the demo core is host-neutral", () => {
  const files = readdirSync(CORE).filter((name) => name.endsWith(".ts"));

  test("it has no node builtins, no process, no host IP header", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const source = readFileSync(join(CORE, name), "utf8");
      expect(source, `${name} imports a node builtin`).not.toMatch(
        /(?:from|require\s*\(|import\s*\()\s*["']node:/,
      );
      expect(source, `${name} reads the Node process`).not.toMatch(
        /\bprocess\.(?:env|argv|platform|cwd|exit)\b/,
      );
      expect(source, `${name} names a host header`).not.toMatch(/\bcf-[a-z]/i);
    }
  });

  test("it has no module-level mutable state", () => {
    for (const name of files) {
      const source = readFileSync(join(CORE, name), "utf8");
      expect(source, `${name} declares a module-level let/var`).not.toMatch(/^(?:let|var)\s/m);
      expect(source, `${name} declares a module-level mutable collection`).not.toMatch(
        /^const\s+\w+\s*=\s*new\s+(?:Map|Set)\b/m,
      );
    }
  });

  test("the Worker entry stays under 40 lines", () => {
    const entry = readFileSync(join(ROOT, "deploy/cloudflare-worker/src/index.ts"), "utf8");
    expect(entry.split("\n").length).toBeLessThanOrEqual(40);
  });
});

describe("budget overrides", () => {
  test("a bad or missing override falls back to the safe default", async () => {
    const { resolveBudget, DEFAULT_BUDGET } = await import("../../../../deploy/demo-core/src/index.ts");
    const resolved = resolveBudget({
      dailyCrawls: Number.NaN,
      dailyPages: -1,
      isolateCrawls: undefined,
      pagesPerCrawl: 0,
      crawlDeadlineMs: Number.POSITIVE_INFINITY,
    });
    expect(resolved).toEqual(DEFAULT_BUDGET);
    expect(resolveBudget({ dailyCrawls: 12, pagesPerCrawl: 4 })).toEqual({
      ...DEFAULT_BUDGET,
      dailyCrawls: 12,
      pagesPerCrawl: 4,
    });
  });
});
