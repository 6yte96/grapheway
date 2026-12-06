/**
 * Vercel entry. Vercel reads `config` statically from this file, so the
 * `runtime: "edge"` literal must live here; the handler is the prebuilt
 * `handler.js` bundle of `entry.ts` (see `bun run build:edge`).
 */
export const config = { runtime: "edge" };

import handler from "../handler.js";

export default handler;
