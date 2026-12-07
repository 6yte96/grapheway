/**
 * Self-hosted Node/Bun entry point.
 *
 * `main.js` is the committed, self-contained bundle of this file; `node
 * main.js` (Node 18+) and `bun main.js` both run it. This source is the
 * readable version and is type-checked with the rest of the repo.
 *
 * The bundle exists because Node cannot resolve the repo's `.js`-to-`.ts`
 * imports or the tsconfig `paths` map, the same reason the Deno entry ships a
 * bundle. Rebuild it after any `demo-core` or package change.
 */

import { createNodeServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3000);
const server = createNodeServer(process.env);

server.listen(port, () => {
  console.log(`grapheway demo listening on http://localhost:${port}`);
});
