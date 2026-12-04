/**
 * A DNS-over-HTTPS resolver for the SSRF guard on hosts with no egress
 * backstop (Vercel, Netlify).
 *
 * The core's literal guard rejects loopback, private, link-local and metadata
 * names. On a host that can reach its own private network, a public-looking
 * name can still resolve into it; `resolveHost` closes that gap by resolving A
 * and AAAA records before the crawl and checking every answer.
 *
 * This is best effort, not a network boundary: the crawl resolves the name
 * again when it fetches, so DNS rebinding remains possible. ADR-003 §7 says so
 * and a host without a real egress rule or this hook is not supported.
 *
 * The resolver uses one fixed DoH endpoint (Cloudflare by default) through
 * `fetch`, so it works on the edge runtime where `node:dns` is unavailable.
 * Answers are cached briefly and bounded.
 */

export interface DohResolverOptions {
  /** DoH JSON endpoint. Default `https://cloudflare-dns.com/dns-query`. */
  endpoint?: string;
  /** Injectable fetch for tests. */
  fetch?: typeof fetch;
  /** Positive-answer cache TTL. Default 60,000 ms. */
  ttlMs?: number;
  /** Positive-answer cache bound. Default 256 names. */
  maxEntries?: number;
  /** Per-query deadline. Default 2,000 ms, well under the 8 s fetch timeout. */
  timeoutMs?: number;
  /** Clock override for tests. */
  now?: () => number;
}

interface DohAnswer {
  type: number;
  data: string;
}

interface DohResponse {
  Status?: number;
  Answer?: DohAnswer[];
}

const TYPE_A = 1;
const TYPE_AAAA = 28;

export function createDohResolver(
  options: DohResolverOptions = {},
): (hostname: string) => Promise<string[]> {
  const endpoint = (options.endpoint ?? "https://cloudflare-dns.com/dns-query").replace(/\/+$/, "");
  const doFetch = options.fetch ?? fetch;
  const ttlMs = options.ttlMs ?? 60_000;
  const maxEntries = Math.max(1, options.maxEntries ?? 256);
  const timeoutMs = Math.max(1, options.timeoutMs ?? 2_000);
  const now = options.now ?? (() => Date.now());
  const cache = new Map<string, { addresses: string[]; expiresAt: number }>();

  async function query(name: string, type: number): Promise<string[]> {
    // A resolver that accepts the connection and never answers must abort at
    // the guard's own deadline, not hold the request until the host timeout
    // (BUG-34). The core's catch turns the abort into a fail-closed 400.
    const res = await doFetch(`${endpoint}?name=${encodeURIComponent(name)}&type=${type}`, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`DNS lookup failed with ${res.status}`);
    const body = (await res.json()) as DohResponse;
    if (typeof body.Status === "number" && body.Status !== 0) {
      throw new Error(`DNS lookup returned status ${body.Status}`);
    }
    const answers = Array.isArray(body.Answer) ? body.Answer : [];
    return answers.filter((answer) => answer.type === type && typeof answer.data === "string").map((answer) => answer.data);
  }

  return async (hostname: string): Promise<string[]> => {
    const name = hostname.trim().toLowerCase().replace(/\.$/, "");
    if (!name) return [];

    const at = now();
    const hit = cache.get(name);
    if (hit && hit.expiresAt > at) return hit.addresses;

    const [a, aaaa] = await Promise.all([query(name, TYPE_A), query(name, TYPE_AAAA)]);
    const addresses = [...a, ...aaaa];
    // A successful empty answer is still a resolution: return [] so the core
    // refuses the target instead of treating it as a failed lookup.
    if (cache.size >= maxEntries) {
      for (const [key, entry] of cache) {
        if (entry.expiresAt <= at) cache.delete(key);
      }
      while (cache.size >= maxEntries) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) break;
        cache.delete(oldest);
      }
    }
    cache.set(name, { addresses, expiresAt: at + ttlMs });
    return addresses;
  };
}
