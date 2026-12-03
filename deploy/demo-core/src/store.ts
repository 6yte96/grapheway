/**
 * The default state store: one bounded Map per demo instance.
 *
 * Nothing here is module-level. Each `createHostedDemo` call builds its own
 * store unless the adapter passes one, so two instances (or two tests) never
 * share counters. This is the "per isolate" default the ADR describes.
 */

import type { DemoStore } from "./types.ts";

interface Entry {
  value: unknown;
  expiresAt: number;
}

/** A store with the default in-process size exposed for tests and monitoring. */
export interface MemoryStore extends DemoStore {
  /** Entries currently held (expired entries are swept on insert). */
  readonly size: number;
  /** Keys currently held, insertion order. */
  keys(): string[];
}

/**
 * Create a bounded in-process store.
 *
 * `limit` caps the whole map (rate buckets dominate). Expired entries are
 * swept first, then the oldest insertion is dropped until there is room, so a
 * burst of unique clients cannot grow memory without bound.
 */
export function createMemoryStore(limit = 5_000): MemoryStore {
  const map = new Map<string, Entry>();

  const makeRoom = (now: number): void => {
    for (const [key, entry] of map) {
      if (entry.expiresAt <= now) map.delete(key);
    }
    while (map.size >= limit) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) return;
      map.delete(oldest);
    }
  };

  return {
    get size(): number {
      return map.size;
    },

    keys(): string[] {
      return [...map.keys()];
    },

    get(key: string, now: number): unknown {
      const entry = map.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now) {
        map.delete(key);
        return undefined;
      }
      return entry.value;
    },

    set(key: string, value: unknown, expiresAt: number, now: number): void {
      if (!map.has(key)) makeRoom(now);
      map.set(key, { value, expiresAt });
    },

    delete(key: string): void {
      map.delete(key);
    },

    incr(key: string, amount: number, now: number, expiresAt: number): number {
      const entry = map.get(key);
      if (!entry || entry.expiresAt <= now) {
        if (!entry) makeRoom(now);
        map.set(key, { value: amount, expiresAt });
        return amount;
      }
      const next = Number(entry.value) + amount;
      entry.value = next;
      return next;
    },
  };
}
