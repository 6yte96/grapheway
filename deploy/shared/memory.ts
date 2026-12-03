/**
 * An async in-process store for tests and for hosts that want the same
 * `MaybePromise` seam as a shared store without an external service.
 *
 * It wraps the core's bounded memory store, so it has the same expiry and
 * bound rules; only the method surface is asynchronous.
 */

import { createMemoryStore } from "../demo-core/src/index.ts";
import type { DemoStore } from "../demo-core/src/index.ts";

export function createAsyncMemoryStore(limit = 5_000): DemoStore {
  const memory = createMemoryStore(limit);
  return {
    get: async (key, now) => memory.get(key, now),
    set: async (key, value, expiresAt, now) => {
      memory.set(key, value, expiresAt, now);
    },
    delete: async (key) => {
      memory.delete(key);
    },
    incr: async (key, amount, now, expiresAt) => memory.incr(key, amount, now, expiresAt),
  };
}
