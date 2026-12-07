/**
 * Deno Deploy / self-hosted Deno entry point.
 *
 * `main.js` is the committed, self-contained bundle of this file; Deno runs
 * that bundle. This source is the readable version and is type-checked with
 * the rest of the repo. The runtime global is declared here, at the edge of
 * the repo, so `deploy/demo-core` and the handler stay portable and do not
 * depend on Deno's type package.
 */

import { createDenoHandler, type DenoInfo } from "./handler.ts";

declare const Deno: {
  env: { toObject(): Record<string, string> };
  serve(
    handler: (request: Request, info: DenoInfo) => Promise<Response>,
  ): unknown;
};

Deno.serve(createDenoHandler(Deno.env.toObject()));
