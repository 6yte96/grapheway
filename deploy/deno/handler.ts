/**
 * Grapheway Hosted MCP — the Deno entry.
 *
 * `Deno.serve` in `entry.ts` calls this handler with a Web `Request` and the
 * runtime's connection info. The handler rebuilds the request with the socket
 * address as an internal header, deletes any client-supplied copy, then hands
 * the request to `deploy/demo-core`.
 *
 * No Deno global is referenced here, so the entry runs and is tested in Bun.
 */

import { createHostedDemo, type HostedDemo } from "../demo-core/src/index.ts";
import { denoAdapter, type DenoEnv, type DenoOptions } from "./src/env.ts";

/** The internal header the entry owns; never accepted from a client. */
export const REMOTE_ADDR_HEADER = "x-deno-remote-addr";

/** The subset of `Deno.ServeHandlerInfo` the entry reads. */
export interface DenoInfo {
  remoteAddr?: { hostname?: string };
}

/**
 * Copy the socket address into the internal identity header.
 *
 * A client can set `x-deno-remote-addr` on the way in, so the entry deletes it
 * before writing the runtime value. `new Request(input, { headers })` unions
 * the init headers with the input's own, so the stale copy is cleared again on
 * the rebuilt request.
 */
export function withRemoteAddr(request: Request, info?: DenoInfo): Request {
  const headers = new Headers(request.headers);
  headers.delete(REMOTE_ADDR_HEADER);
  const ip = info?.remoteAddr?.hostname?.trim();
  if (ip) headers.set(REMOTE_ADDR_HEADER, ip);
  const rebuilt = new Request(request, { headers });
  rebuilt.headers.delete(REMOTE_ADDR_HEADER);
  if (ip) rebuilt.headers.set(REMOTE_ADDR_HEADER, ip);
  return rebuilt;
}

/**
 * Build one handler with its own demo instance. `env` comes from the entry
 * (`Deno.env`), never from the core.
 */
export function createDenoHandler(
  env: DenoEnv = {},
  options: DenoOptions = {},
): (request: Request, info?: DenoInfo) => Promise<Response> {
  let demo: HostedDemo | undefined;

  return async function handler(request, info): Promise<Response> {
    if (!demo) demo = createHostedDemo(denoAdapter(env, options));
    return demo.fetch(withRemoteAddr(request, info));
  };
}
