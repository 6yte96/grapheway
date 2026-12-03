/**
 * Grapheway Hosted MCP — the Cloudflare Worker entry.
 *
 * All behaviour lives in `deploy/demo-core`. This file only reads the
 * deployment environment and passes one adapter; one demo instance per
 * isolate. See `env.ts` for the Cloudflare mapping.
 */

import { createHostedDemo, type DemoAdapter, type HostedDemo } from "../../demo-core/src/index.ts";
import { cloudflareAdapter, type WorkerContext, type WorkerEnv } from "./env.ts";

let demo: HostedDemo | undefined;

export default {
  fetch(
    request: Request,
    env: WorkerEnv = {},
    ctx?: WorkerContext,
  ): Promise<Response> {
    if (!demo) {
      const adapter: DemoAdapter = cloudflareAdapter(env, ctx);
      demo = createHostedDemo(adapter);
    }
    return demo.fetch(request);
  },
};
