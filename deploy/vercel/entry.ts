/**
 * Grapheway Hosted MCP — the Vercel handler source.
 *
 * Bundled to `handler.js`; `api/index.js` is the static Vercel entry that
 * declares the Edge runtime. Vercel Edge calls the default export with a Web
 * `Request` and returns our `Response`. All behaviour lives in
 * `deploy/demo-core`; this file only reads the environment and rebuilds the
 * pre-rewrite path.
 *
 * `vercel.json` rewrites every public path to `/api` and carries the original
 * path in `__gw_path`, so a function hosted at `/api` can still route
 * `/graph`, `/mcp` and the rest. The marker is removed before the core sees
 * the request.
 */

import { createHostedDemo, type HostedDemo } from "../demo-core/src/index.ts";
import { vercelAdapter, type VercelEnv, type VercelOptions } from "./src/env.ts";

/**
 * Mirrors the literal in `api/index.js`, which is the file Vercel reads. Kept
 * here so the host test asserts the same runtime the deployment declares.
 */
export const config = { runtime: "edge" as const };

/** The query key that carries the pre-rewrite pathname. */
export const REWRITE_PATH_PARAM = "__gw_path";

export interface VercelContext {
  waitUntil?: (promise: Promise<unknown>) => void;
}

/**
 * Rebuild the request the visitor made. Vercel may hand the function the
 * rewrite destination (`/api`) instead of the public path; the marker restores
 * the pathname while keeping every other query parameter intact.
 */
export function requestWithOriginalPath(request: Request): Request {
  const url = new URL(request.url);
  const marker = url.searchParams.get(REWRITE_PATH_PARAM);
  if (marker === null) return request;
  url.searchParams.delete(REWRITE_PATH_PARAM);
  url.pathname = marker.startsWith("/") ? marker : `/${marker}`;
  return new Request(url, request);
}

/**
 * Build one handler with its own demo instance (and therefore its own cache,
 * rate buckets and single-flight map). `process.env` is read once per
 * instance, which matches an edge isolate.
 */
export function createVercelHandler(
  env: VercelEnv = process.env as VercelEnv,
  options: VercelOptions = {},
): (request: Request, context?: VercelContext) => Promise<Response> {
  let demo: HostedDemo | undefined;
  let waitUntil: ((promise: Promise<unknown>) => void) | undefined;

  return async function handler(request, context): Promise<Response> {
    if (!demo) {
      demo = createHostedDemo(
        vercelAdapter(env, {
          ...options,
          waitUntil: (promise) => waitUntil?.(promise),
        }),
      );
    }
    waitUntil = context?.waitUntil?.bind(context);
    try {
      return await demo.fetch(requestWithOriginalPath(request));
    } finally {
      waitUntil = undefined;
    }
  };
}

const handler = createVercelHandler();

export default handler;
