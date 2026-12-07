/**
 * Deno Deploy / self-hosted Deno entry point.
 *
 * Deno Deploy runs the configured dynamic entrypoint with `deno run`, so a
 * top-level `Deno.serve` starts the app. The runtime global is declared here,
 * at the edge of the repo, so `deploy/demo-core` and the handler stay portable
 * and type-check without Deno's type package.
 */

import { createDenoHandler, type DenoInfo } from "./handler.ts";

declare const Deno: {
  env: { toObject(): Record<string, string> };
  serve(
    handler: (request: Request, info: DenoInfo) => Promise<Response>,
  ): unknown;
};

Deno.serve(createDenoHandler(Deno.env.toObject()));
