/**
 * Self-hosted Node/Bun server for the hosted demo.
 *
 * `node:http` is one entry for Node 18+ and Bun. The server converts the
 * Node request to a Web `Request`, hands it to the core-backed handler and
 * streams the Web `Response` back. All behaviour lives in `deploy/demo-core`.
 *
 * Trust model: the socket address is the rate identity by default. Only when
 * `GRAPHEWAY_DEMO_TRUST_PROXY=1` (or `trustProxy: true`) is `x-forwarded-for`
 * read, and only the first value. Set it only behind a reverse proxy that
 * overwrites the header; otherwise a client could pick its own bucket.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { firstForwardedIp, truthy, type EnvMap } from "../shared/env.ts";
import { createNodeHandler } from "./handler.ts";
import {
  NODE_ADDR_HEADER,
  nodeOrigin,
  type NodeEnv,
  type NodeOptions,
} from "./src/env.ts";

export interface NodeServerOptions extends NodeOptions {
  /** Trust `x-forwarded-for`; only set behind a proxy that overwrites it. */
  trustProxy?: boolean;
}

/**
 * Convert one Node request to a Web `Request`.
 *
 * The inbound internal header is always deleted; the socket address is
 * authoritative unless the caller opted into the proxy header. The Request URL
 * uses the adapter's public origin, so the core never sees the listener's
 * `127.0.0.1:<port>` form.
 */
export function requestFromNode(
  req: IncomingMessage,
  origin: string,
  options: { trustProxy?: boolean } = {},
): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  headers.delete(NODE_ADDR_HEADER);
  const forwarded = options.trustProxy ? firstForwardedIp(headers.get("x-forwarded-for")) : undefined;
  const ip = forwarded ?? req.socket.remoteAddress?.trim();
  if (ip) headers.set(NODE_ADDR_HEADER, ip);

  const method = (req.method ?? "GET").toUpperCase();
  const init: RequestInit & { duplex?: "half" } = { method, headers };
  if (method !== "GET" && method !== "HEAD") {
    init.body = Readable.toWeb(req) as unknown as ReadableStream;
    init.duplex = "half";
  }
  return new Request(new URL(req.url ?? "/", origin), init);
}

/** Stream a Web `Response` back to the Node response. */
export async function respondFromWeb(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  for (const [name, value] of response.headers) res.setHeader(name, value);
  if (!response.body) {
    res.end();
    return;
  }
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
  } finally {
    reader.releaseLock();
  }
  res.end();
}

/**
 * Build the server without listening. `PORT` is only for `main.js`; the same
 * env object drives the adapter, so origin and listener agree.
 */
export function createNodeServer(
  env: NodeEnv = process.env as NodeEnv,
  options: NodeServerOptions = {},
): Server {
  const handler = createNodeHandler(env, options);
  const origin = nodeOrigin(env);
  const trustProxy = options.trustProxy ?? truthy(env.GRAPHEWAY_DEMO_TRUST_PROXY);

  return createServer((req, res) => {
    void (async () => {
      const response = await handler(requestFromNode(req, origin, { trustProxy }));
      await respondFromWeb(res, response);
    })().catch((error: unknown) => {
      // Never echo a request or a target; a short class name is enough to tell
      // an operator which process failed.
      console.error("grapheway host: unhandled request error", error instanceof Error ? error.name : "unknown");
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.setHeader("retry-after", "60");
      }
      res.end("grapheway host error");
    });
  });
}
