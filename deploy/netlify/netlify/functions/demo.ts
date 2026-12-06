/**
 * Grapheway Hosted MCP — the Netlify Functions v2 entry.
 *
 * Netlify calls the default export with a Web `Request` and calls
 * `context.waitUntil`, so the whole demo runs from `deploy/demo-core` with no
 * adapter rewrite. All behaviour lives in the core.
 */

import { createHostedDemo, type HostedDemo } from "../../../demo-core/src/index.ts";
import {
  netlifyAdapter,
  withClientIp,
  type NetlifyContext,
  type NetlifyEnv,
  type NetlifyOptions,
} from "../../src/env.ts";

/** Every public path goes to this one function. */
export const config = { path: "/*" };

export function createNetlifyHandler(
  env: NetlifyEnv = process.env as NetlifyEnv,
  options: NetlifyOptions = {},
): (request: Request, context?: NetlifyContext) => Promise<Response> {
  let demo: HostedDemo | undefined;
  let waitUntil: ((promise: Promise<unknown>) => void) | undefined;

  return async function handler(request, context = {}): Promise<Response> {
    if (!demo) {
      demo = createHostedDemo(
        netlifyAdapter(env, {
          ...options,
          waitUntil: (promise) => waitUntil?.(promise),
        }),
      );
    }
    waitUntil = context.waitUntil?.bind(context);
    try {
      return await demo.fetch(withClientIp(request, context));
    } finally {
      waitUntil = undefined;
    }
  };
}

const handler = createNetlifyHandler();

export default handler;
