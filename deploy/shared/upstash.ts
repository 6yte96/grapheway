/**
 * Shared Upstash Redis state for the demo, behind the existing `DemoStore`
 * seam.
 *
 * Vercel KV was sunset into Upstash Redis in December 2024; the old REST names
 * still work, so one adapter serves both `GRAPHEWAY_DEMO_STORE=kv` (legacy
 * `KV_REST_API_*`) and `GRAPHEWAY_DEMO_STORE=upstash` (the integration names).
 * The token is a host secret, never logged, never sent anywhere except the
 * configured REST URL.
 *
 * The store holds exactly what the core puts in `DemoStore`: snapshots,
 * negative-cache entries, rate buckets and budget counters. Crawled page
 * bodies are not written here; the core keeps them instance-local so a KV
 * value can never hold raw HTML (ADR-003 §3).
 */

import type { DemoStore } from "../demo-core/src/index.ts";
import type { EnvMap } from "./env.ts";

export interface UpstashStoreOptions {
  url: string;
  token: string;
  /** Injectable for tests; defaults to global fetch. */
  fetch?: typeof fetch;
}

export interface UpstashResponse {
  result?: unknown;
  error?: string;
}

/**
 * A store that refuses every operation.
 *
 * Used when a shared store is requested but its URL or token is missing. The
 * core turns each throw into a `503` with `retry-after`, so a misconfigured
 * host fails closed instead of silently falling back to an unbounded memory
 * store that weakens the budget.
 */
export function createUnavailableStore(reason: string): DemoStore {
  const fail = (): never => {
    throw new Error(reason);
  };
  return {
    get: async () => fail(),
    set: async () => fail(),
    delete: async () => fail(),
    incr: async () => fail(),
  };
}

/**
 * Increment a counter and set its expiry only when the key has none. One
 * atomic Lua call keeps the fixed window from sliding under concurrent
 * requests, and works on any Redis-compatible REST endpoint.
 */
const INCR_WITH_TTL = [
  "local n = redis.call('INCRBY', KEYS[1], ARGV[1])",
  "if redis.call('PTTL', KEYS[1]) < 0 then",
  "  redis.call('PEXPIRE', KEYS[1], ARGV[2])",
  "end",
  "return n",
].join("\n");

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function decode(raw: unknown): unknown {
  if (raw === null || raw === undefined) return undefined;
  if (!isString(raw)) return raw;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

function encode(value: unknown): string {
  const encoded = JSON.stringify(value);
  return encoded === undefined ? "null" : encoded;
}

/** Ten years; longer expiries are stored without a TTL (the core's indexes). */
const LONG_TTL_MS = 10 * 365 * 24 * 60 * 60 * 1_000;

export function createUpstashStore(options: UpstashStoreOptions): DemoStore {
  const endpoint = options.url.replace(/\/+$/, "");
  const token = options.token;
  const doFetch = options.fetch ?? fetch;

  async function command(body: unknown[]): Promise<unknown> {
    const res = await doFetch(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      // Never include the body or the token: it may echo a secret.
      throw new Error(`state store returned ${res.status}`);
    }
    const data = (await res.json()) as UpstashResponse;
    if (data.error) throw new Error(`state store error: ${data.error}`);
    return data.result;
  }

  return {
    // Every instance talking to this endpoint shares one budget and cache.
    shared: true,

    async get(key: string): Promise<unknown> {
      return decode(await command(["GET", key]));
    },

    async set(key: string, value: unknown, expiresAt: number, now: number): Promise<void> {
      const json = encode(value);
      const ttl = expiresAt - now;
      if (!Number.isFinite(ttl)) {
        await command(["SET", key, json]);
        return;
      }
      if (ttl <= 0) return; // already expired; do not write a fresh value
      if (ttl > LONG_TTL_MS) {
        await command(["SET", key, json]);
        return;
      }
      await command(["SET", key, json, "PX", String(Math.max(1, Math.floor(ttl)))]);
    },

    async delete(key: string): Promise<void> {
      await command(["DEL", key]);
    },

    async incr(key: string, amount: number, now: number, expiresAt: number): Promise<number> {
      const ttl = Math.max(1, Math.floor(expiresAt - now));
      const result = await command([
        "EVAL",
        INCR_WITH_TTL,
        "1",
        key,
        String(amount),
        String(ttl),
      ]);
      const value = Number(result);
      if (!Number.isFinite(value)) throw new Error("state store returned a non-numeric counter");
      return value;
    },
  };
}

function pair(env: EnvMap, urlName: string, tokenName: string): { url?: string; token?: string } {
  return {
    url: env[urlName]?.trim() || undefined,
    token: env[tokenName]?.trim() || undefined,
  };
}

/**
 * Resolve `GRAPHEWAY_DEMO_STORE` to a store.
 *
 * Unset or `memory` returns undefined so the core's bounded in-process store
 * applies. `upstash` prefers the Upstash names, `kv` keeps the legacy
 * `KV_REST_API_*` pair first for a migrated Vercel KV store, and either falls
 * back to the other pair. Any other value, or a selected store without
 * credentials, is a refusing store (503), never a silent downgrade.
 */
export function storeFromEnv(env: EnvMap, fetchImpl?: typeof fetch): DemoStore | undefined {
  const kind = (env.GRAPHEWAY_DEMO_STORE ?? "").trim().toLowerCase();
  if (kind === "" || kind === "memory" || kind === "in-memory") return undefined;
  if (kind !== "upstash" && kind !== "kv") {
    return createUnavailableStore(
      `unknown GRAPHEWAY_DEMO_STORE "${kind}"; use "upstash", "kv" or "memory"`,
    );
  }

  const upstash = pair(env, "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN");
  const kv = pair(env, "KV_REST_API_URL", "KV_REST_API_TOKEN");
  const candidates = kind === "kv" ? [kv, upstash] : [upstash, kv];
  for (const candidate of candidates) {
    if (candidate.url && candidate.token) {
      return createUpstashStore({ url: candidate.url, token: candidate.token, fetch: fetchImpl });
    }
  }
  return createUnavailableStore(
    `GRAPHEWAY_DEMO_STORE=${kind} but its REST URL/token are not configured`,
  );
}
