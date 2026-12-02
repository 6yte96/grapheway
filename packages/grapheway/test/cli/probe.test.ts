import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { createServer as createBareServer } from "node:net";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { parseProbeFlags } from "../../src/cli/commands.ts";

const CLI = fileURLToPath(new URL("../../src/cli/cli.ts", import.meta.url));

interface FixtureServer {
  base: string;
  close: () => Promise<void>;
}

async function listen(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<FixtureServer> {
  const sockets = new Set<Socket>();
  const server: Server = createServer(handler);
  server.on("connection", (socket: Socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return {
    base: `http://127.0.0.1:${port}`,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/** A free TCP port: listen on :0, read it, close. */
async function freePort(): Promise<number> {
  const probe = createBareServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const addr = probe.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

function htmlPage(title: string, body: string): string {
  return `<html><head><title>${title} | Fixture</title></head><body>${body}</body></html>`;
}

let onePage: FixtureServer;
let notFound: FixtureServer;
const tmpDirs: string[] = [];

beforeAll(async () => {
  onePage = await listen((_req, res) => {
    res.setHeader("content-type", "text/html");
    res.end(htmlPage("One Page", `<h1>One Page</h1><p>${"content ".repeat(40)}</p>`));
  });
  notFound = await listen((_req, res) => {
    res.statusCode = 404;
    res.end("not found");
  });
});

afterAll(async () => {
  await Promise.all([onePage.close(), notFound.close()]);
  await Promise.all(tmpDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempOut(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "grapheway-probe-"));
  tmpDirs.push(dir);
  return dir;
}

interface CliRun {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

/**
 * Run the CLI as a child process. Must be async: the fixture server lives in
 * this process, so blocking on the child would starve the fixture.
 */
function runCli(args: string[], timeoutMs = 30_000): Promise<CliRun> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout?.on("data", (chunk: Buffer | string) => {
      stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk: Buffer | string) => {
      stderr += String(chunk);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

describe("BUG-01 — the CLI must not export an empty snapshot", () => {
  test("a zero-page probe exits 1 and writes no files", async () => {
    const out = await tempOut();
    const result = await runCli(["probe", notFound.base, "--no-serve", "--out", out, "--max-pages", "2"]);
    expect(result.timedOut).toBe(false);
    expect(result.code).toBe(1);
    const output = `${result.stdout}\n${result.stderr}`;
    expect(output).toContain(notFound.base);
    expect(output).toMatch(/no pages/i);
    expect(await readdir(out)).toEqual([]);
  }, 40_000);

  test("a one-page probe still exits 0 and exports", async () => {
    const out = await tempOut();
    const result = await runCli(["probe", onePage.base, "--no-serve", "--out", out, "--max-pages", "1"]);
    expect(result.timedOut).toBe(false);
    expect(result.code).toBe(0);
    expect(await readdir(out)).toContain("graph.json");
  }, 40_000);
});

describe("BUG-04 — probe --port must bind the port it prints", () => {
  function readBannerPort(child: ChildProcess): Promise<number> {
    return new Promise<number>((resolve, reject) => {
      let buffer = "";
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error(`no banner within 15s; output so far:\n${buffer}`));
      }, 15_000);
      child.stdout?.on("data", (chunk: Buffer | string) => {
        buffer += String(chunk);
        const match = buffer.match(/discovery\s+http:\/\/localhost:(\d+)\/\.well-known\/agent/);
        if (match?.[1]) {
          clearTimeout(timer);
          resolve(Number(match[1]));
        }
      });
      child.on("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`probe exited before serving (code ${code}):\n${buffer}`));
      });
    });
  }

  async function stopChild(child: ChildProcess): Promise<void> {
    child.kill("SIGTERM");
    await new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", () => resolve());
      setTimeout(() => {
        child.kill("SIGKILL");
        resolve();
      }, 2000);
    });
  }

  function spawnProbe(port: string): ChildProcess {
    return spawn(process.execPath, [CLI, "probe", onePage.base, "--max-pages", "1", "--port", port], {
      stdio: ["ignore", "pipe", "pipe"],
    });
  }

  test("the banner port is the listening port and serves discovery", async () => {
    const port = await freePort();
    const child = spawnProbe(String(port));
    try {
      const printed = await readBannerPort(child);
      expect(printed).toBe(port);
      const res = await fetch(`http://127.0.0.1:${port}/.well-known/agent`);
      expect(res.status).toBe(200);
      const discovery = (await res.json()) as { protocol?: string };
      expect(discovery.protocol).toBe("grapheway");
    } finally {
      await stopChild(child);
    }
  }, 25_000);

  test("--port 0 binds an ephemeral port instead of falling back to 4321", async () => {
    const child = spawnProbe("0");
    try {
      const printed = await readBannerPort(child);
      expect(printed).toBeGreaterThan(0);
      expect(printed).not.toBe(4321);
      const res = await fetch(`http://127.0.0.1:${printed}/.well-known/agent`);
      expect(res.status).toBe(200);
    } finally {
      await stopChild(child);
    }
  }, 25_000);

  test("parseProbeFlags keeps --port 0", () => {
    expect(parseProbeFlags(["https://x.example", "--port", "0"]).port).toBe(0);
  });
});
