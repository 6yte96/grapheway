/**
 * Grapheway Hosted MCP — the Node/Bun handler.
 *
 * One demo instance per process, like an edge isolate. Every host-specific
 * detail (origin, identity, store, resolver) comes from `nodeAdapter`; the
 * request itself is rebuilt by `server.ts` before it reaches this handler.
 */

import { createHostedDemo, type HostedDemo } from "../demo-core/src/index.ts";
import { nodeAdapter, type NodeEnv, type NodeOptions } from "./src/env.ts";

export function createNodeHandler(
  env: NodeEnv = process.env as NodeEnv,
  options: NodeOptions = {},
): (request: Request) => Promise<Response> {
  let demo: HostedDemo | undefined;

  return async function handler(request: Request): Promise<Response> {
    if (!demo) demo = createHostedDemo(nodeAdapter(env, options));
    return demo.fetch(request);
  };
}

const handler = createNodeHandler();

export default handler;
