/**
 * URL safety for the hosted demo (best-effort SSRF guard).
 *
 * The WHATWG parser normalizes decimal/hex IPv4 and IPv6 literals, so the
 * checks see the canonical address. DNS names are optional work: when the
 * adapter supplies `resolveHost`, every resolved address is checked too.
 * Redirect hops are not this function's job; the crawler refuses to leave the
 * target origin, so a redirect cannot reach a private address.
 */

import { isPrivateHost } from "../../../packages/grapheway/src/core/index.ts";

/**
 * Strip the brackets the URL parser keeps on IPv6 hostnames and the single
 * trailing dot of a fully-qualified name, so the guard and `resolveHost` see
 * the same normalized name (BUG-23).
 */
export function bareHost(raw: string): string {
  const host = raw.trim().toLowerCase();
  const unbracketed = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  return unbracketed.replace(/\.+$/, "");
}

/** True when the URL is http(s), credential-free and not a private literal. */
export function isSafeUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  return !isPrivateHost(bareHost(url.hostname));
}
