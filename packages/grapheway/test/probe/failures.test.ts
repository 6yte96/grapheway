import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { crawlSite, probeSite, summarizeProbe } from "../../src/probe/index.ts";
import * as probeModule from "../../src/probe/index.ts";

// Named through the namespace so the missing export fails this test, not the
// whole file, while the fix is red.
const ProbeZeroPagesError = probeModule.ProbeZeroPagesError;

// ── Local fixtures (hermetic: 127.0.0.1 only, no network) ────────────────

interface FixtureServer {
  base: string;
  hits: () => number;
  paths: () => string[];
  close: () => Promise<void>;
}

async function listen(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<FixtureServer> {
  const sockets = new Set<Socket>();
  const paths: string[] = [];
  let hits = 0;
  const server: Server = createServer((req, res) => {
    hits++;
    paths.push(new URL(req.url ?? "/", "http://localhost").pathname);
    handler(req, res);
  });
  server.on("connection", (socket: Socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return {
    base: `http://127.0.0.1:${port}`,
    hits: () => hits,
    paths: () => paths,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

function htmlPage(title: string, body: string): string {
  return `<html><head><title>${title} | Fixture</title></head><body>${body}</body></html>`;
}

const CONFORMANCE = fileURLToPath(new URL("../../../../scripts/conformance.mjs", import.meta.url));

// ── BUG-01: probe must fail when it fetched no page ─────────────────────

describe("BUG-01 — probe fails when it fetched nothing", () => {
  let notFound: FixtureServer;
  let onePage: FixtureServer;

  beforeAll(async () => {
    notFound = await listen((_req, res) => {
      res.statusCode = 404;
      res.end("not found");
    });
    onePage = await listen((_req, res) => {
      res.setHeader("content-type", "text/html");
      res.end(htmlPage("One Page", `<h1>One Page</h1><p>${"content ".repeat(40)}</p>`));
    });
  });

  afterAll(async () => {
    await Promise.all([notFound.close(), onePage.close()]);
  });

  test("a 404 root rejects with a typed error naming the URL and the status", async () => {
    const error = await probeSite(notFound.base, { maxPages: 1 }).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ProbeZeroPagesError);
    const typed = error as InstanceType<typeof ProbeZeroPagesError>;
    expect(typed.url).toBe(notFound.base);
    expect(typed.message).toContain(notFound.base);
    expect(typed.message).toMatch(/404/);
  });

  test("an unresolvable host rejects instead of exporting an empty snapshot", async () => {
    const dead = "http://grapheway-no-such-host.invalid";
    const error = await probeSite(dead, {
      maxPages: 1,
      fetchTimeoutMs: 500,
      crawlDeadlineMs: 2500,
    }).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ProbeZeroPagesError);
    expect((error as InstanceType<typeof ProbeZeroPagesError>).message).toContain(dead);
  });

  test("a server that closes the socket rejects", async () => {
    const silent = await listen((req) => {
      req.socket.destroy();
    });
    try {
      const error = await probeSite(silent.base, { maxPages: 1 }).then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(ProbeZeroPagesError);
    } finally {
      await silent.close();
    }
  });

  test("one reachable page still succeeds", async () => {
    const result = await probeSite(onePage.base, { maxPages: 1, maxDepth: 1 });
    expect(result.stats.pages).toBe(1);
    expect(result.pages[0]?.title).toContain("One Page");
  });

  test("a partial crawl keeps its pages and reports the failure", async () => {
    const partial = await listen((req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/") {
        res.setHeader("content-type", "text/html");
        res.end(htmlPage("Partial", `<h1>Partial</h1><a href="/broken">Broken</a>`));
        return;
      }
      if (path === "/broken") {
        res.statusCode = 503;
        res.end("boom");
        return;
      }
      res.statusCode = 404;
      res.end("no");
    });
    try {
      const result = await probeSite(partial.base, { maxPages: 5, maxDepth: 2 });
      expect(result.stats.pages).toBe(1);
      expect(result.stats.failed).toBeGreaterThanOrEqual(1);
      expect(result.stats.failures?.[0]?.url).toContain("/broken");
      expect(summarizeProbe(result)).toContain("failed:");
    } finally {
      await partial.close();
    }
  });
});

// ── BUG-02: every network boundary is bounded ───────────────────────────

describe("BUG-02 — network timeouts", () => {
  test("a hanging server times out per request instead of hanging the crawl", async () => {
    const hang = await listen(() => {
      // Accept the connection and never answer.
    });
    try {
      const started = performance.now();
      const crawl = await crawlSite(hang.base, {
        maxPages: 2,
        respectRobots: false,
        fetchTimeoutMs: 200,
        crawlDeadlineMs: 5000,
      });
      const elapsed = performance.now() - started;
      expect(elapsed).toBeLessThan(2500);
      expect(crawl.pages.size).toBe(0);
      expect(crawl.stats.failed).toBe(1);
      expect(crawl.stats.failures?.[0]?.reason).toMatch(/timeout/i);
    } finally {
      await hang.close();
    }
  }, 6000);

  test("the crawl deadline aborts a slow crawl and keeps partial results", async () => {
    const slow = await listen((req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/") {
        res.setHeader("content-type", "text/html");
        const links = Array.from({ length: 10 }, (_, i) => `<a href="/slow-${i}">slow ${i}</a>`).join("");
        res.end(htmlPage("Slow", `<h1>Slow</h1>${links}`));
        return;
      }
      if (path.startsWith("/slow-")) {
        setTimeout(() => {
          if (res.destroyed) return;
          res.setHeader("content-type", "text/html");
          res.end(htmlPage(path, `<h1>${path}</h1>`));
        }, 400);
        return;
      }
      res.statusCode = 404;
      res.end("no");
    });
    try {
      const started = performance.now();
      const crawl = await crawlSite(slow.base, {
        maxPages: 10,
        maxDepth: 2,
        concurrency: 1,
        respectRobots: false,
        fetchTimeoutMs: 5000,
        crawlDeadlineMs: 300,
      });
      const elapsed = performance.now() - started;
      expect(elapsed).toBeLessThan(2500);
      expect(crawl.stats.aborted).toBe(true);
      expect(crawl.stats.abortReason).toMatch(/deadline/i);
      expect(crawl.pages.size).toBeGreaterThanOrEqual(1);
    } finally {
      await slow.close();
    }
  }, 6000);

  test("conformance exits non-zero on a silent server instead of hanging", async () => {
    const hang = await listen(() => {
      // Accept the connection and never answer.
    });
    try {
      const child = spawn(process.execPath, [CONFORMANCE, hang.base], {
        stdio: ["ignore", "pipe", "pipe"],
      });
      const outcome = await new Promise<{ code: number | null; timedOut: boolean }>((resolve) => {
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          resolve({ code: null, timedOut: true });
        }, 15_000);
        child.on("exit", (code) => {
          clearTimeout(timer);
          resolve({ code, timedOut: false });
        });
      });
      expect(outcome.timedOut).toBe(false);
      expect(outcome.code).not.toBe(0);
    } finally {
      await hang.close();
    }
  }, 25_000);
});

// ── P2-05 (forced by BUG-01): robots groups are per-agent ───────────────

describe("robots.txt groups", () => {
  test("GPTBot/ClaudeBot blocks do not apply to grapheway", async () => {
    const site = await listen((req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/robots.txt") {
        res.setHeader("content-type", "text/plain");
        res.end(
          [
            "User-agent: *",
            "Allow: /",
            "",
            "User-agent: GPTBot",
            "Disallow: /",
            "",
            "User-agent: ClaudeBot",
            "Disallow: /",
            "",
          ].join("\n"),
        );
        return;
      }
      if (path === "/") {
        res.setHeader("content-type", "text/html");
        res.end(htmlPage("Open", `<h1>Open</h1><p>${"content ".repeat(30)}</p>`));
        return;
      }
      res.statusCode = 404;
      res.end("no");
    });
    try {
      const crawl = await crawlSite(site.base, { maxPages: 2, maxDepth: 1 });
      expect(crawl.stats.skippedByRobots).toBe(0);
      expect(crawl.pages.size).toBe(1);
    } finally {
      await site.close();
    }
  });

  test("a grapheway group is honored", async () => {
    const site = await listen((req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/robots.txt") {
        res.setHeader("content-type", "text/plain");
        res.end("User-agent: grapheway\nDisallow: /\n");
        return;
      }
      res.setHeader("content-type", "text/html");
      res.end(htmlPage("Blocked", `<h1>Blocked</h1>`));
    });
    try {
      const crawl = await crawlSite(site.base, { maxPages: 2, maxDepth: 1 });
      expect(crawl.stats.skippedByRobots).toBe(1);
      expect(crawl.pages.size).toBe(0);
    } finally {
      await site.close();
    }
  });
});

// ── BUG-11/12: robots gates spec discovery, wildcards are understood ─────

describe("robots.txt gates the OpenAPI probes", () => {
  test("a blanket disallow fetches no spec path (BUG-11)", async () => {
    const site = await listen((req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/robots.txt") {
        res.setHeader("content-type", "text/plain");
        res.end("User-agent: *\nDisallow: /\n");
        return;
      }
      // Every other path is a valid OpenAPI document, so a probe that runs
      // would be recorded.
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ openapi: "3.0.0", paths: {} }));
    });
    try {
      const crawl = await crawlSite(site.base, { maxPages: 3, maxDepth: 1 });
      expect(crawl.pages.size).toBe(0);
      expect(crawl.stats.skippedByRobots).toBe(1);
      expect(site.paths()).toEqual(["/robots.txt"]);
    } finally {
      await site.close();
    }
  });

  test("an allowed crawl still discovers the spec", async () => {
    const site = await listen((req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/robots.txt") {
        res.setHeader("content-type", "text/plain");
        res.end("User-agent: *\nAllow: /\n");
        return;
      }
      if (path === "/openapi.json") {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ openapi: "3.0.0", paths: {} }));
        return;
      }
      if (path === "/") {
        res.setHeader("content-type", "text/html");
        res.end(htmlPage("Home", "<h1>Home</h1>"));
        return;
      }
      res.statusCode = 404;
      res.end("no");
    });
    try {
      const crawl = await crawlSite(site.base, { maxPages: 2, maxDepth: 1 });
      expect(crawl.openApiUrl).toBe(`${site.base}/openapi.json`);
      expect(crawl.pages.size).toBe(1);
    } finally {
      await site.close();
    }
  });

  test("a wildcard disallow blocks matching pages only (BUG-12)", async () => {
    const site = await listen((req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/robots.txt") {
        res.setHeader("content-type", "text/plain");
        res.end("User-agent: *\nDisallow: /*?\n");
        return;
      }
      if (path === "/") {
        res.setHeader("content-type", "text/html");
        res.end(
          htmlPage(
            "Docs",
            '<h1>Docs</h1><a href="/page?x=1">query</a><a href="/page">page</a>',
          ),
        );
        return;
      }
      if (path === "/page") {
        res.setHeader("content-type", "text/html");
        res.end(htmlPage("Page", "<h1>Page</h1>"));
        return;
      }
      res.setHeader("content-type", "text/html");
      res.end(htmlPage("Other", "<h1>Other</h1>"));
    });
    try {
      const crawl = await crawlSite(site.base, { maxPages: 5, maxDepth: 1 });
      expect(site.paths()).not.toContain("/page?x=1");
      expect(site.paths()).toContain("/page");
      expect(crawl.stats.skippedByRobots).toBe(1);
      expect(crawl.pages.size).toBe(2);
    } finally {
      await site.close();
    }
  });
});

// ── BUG-03: redirects stay on the probed origin ─────────────────────────

describe("BUG-03 — cross-origin redirects", () => {
  test("does not fetch or index a redirect target on another origin", async () => {
    const target = await listen((_req, res) => {
      res.setHeader("content-type", "text/html");
      res.end(htmlPage("Internal Secret", `<h1>Internal Secret</h1><p>must not be indexed</p>`));
    });
    const redirector = await listen((_req, res) => {
      res.statusCode = 302;
      res.setHeader("location", `${target.base}/secret`);
      res.end();
    });
    try {
      const crawl = await crawlSite(redirector.base, {
        maxPages: 5,
        respectRobots: false,
        fetchTimeoutMs: 2000,
        crawlDeadlineMs: 10_000,
      });
      expect(target.hits()).toBe(0);
      expect(crawl.pages.size).toBe(0);
      expect(crawl.stats.failed).toBe(1);
      expect(crawl.stats.failures?.[0]?.reason).toMatch(/cross-origin redirect/i);
    } finally {
      await Promise.all([redirector.close(), target.close()]);
    }
  });

  test("still follows and indexes a same-origin redirect", async () => {
    const sameOrigin = await listen((req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/") {
        res.statusCode = 302;
        res.setHeader("location", "/home");
        res.end();
        return;
      }
      if (path === "/home") {
        res.setHeader("content-type", "text/html");
        res.end(htmlPage("Home", `<h1>Home</h1><p>${"welcome ".repeat(30)}</p>`));
        return;
      }
      res.statusCode = 404;
      res.end("no");
    });
    try {
      const crawl = await crawlSite(sameOrigin.base, {
        maxPages: 2,
        respectRobots: false,
        fetchTimeoutMs: 2000,
      });
      expect(crawl.stats.failed).toBe(0);
      expect(crawl.pages.size).toBe(1);
      expect([...crawl.pages.values()][0]?.title).toContain("Home");
    } finally {
      await sameOrigin.close();
    }
  });
});
