/**
 * Small URL helpers shared by the runtime, the probe and the compat layer.
 */

/**
 * Remove every trailing slash: `https://example.com///` -> `https://example.com`.
 *
 * A manual scan keeps this linear. The regex form (`/\/+$/`) backtracks on
 * long runs of slashes, which CodeQL reports as a polynomial ReDoS.
 */
export function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end--;
  return value.slice(0, end);
}

/** Is this IPv4 literal loopback, private, link-local or reserved? */
function isPrivateV4(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast + reserved
  return false;
}

/** IPv4 address from the last 32 bits of an IPv4-mapped IPv6 hex tail. */
function mappedV4(hex: string): string | null {
  if (!/^[0-9a-f]{1,4}$/.test(hex)) return null;
  const n = parseInt(hex, 16);
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

/**
 * Is this hostname a private, loopback, link-local, reserved or metadata
 * target? Pure and runtime-free so the runtime, the Worker and the CLI share
 * one guard. The WHATWG URL parser normalizes decimal/hex IPv4 and IPv6
 * literals before this sees them.
 */
export function isPrivateHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) {
    return true;
  }
  if (h === "metadata.google.internal" || h === "metadata.google") return true;
  if (h === "0.0.0.0" || h === "::" || h === "::1") return true;
  if (isPrivateV4(h)) return true;
  // IPv6: ULA (fc00::/7), link-local (fe80::/10).
  if (/^f[cd][0-9a-f]{2}:/.test(h)) return true;
  if (/^fe[89ab][0-9a-f]:/.test(h)) return true;
  if (h.startsWith("::ffff:")) {
    const tail = h.slice("::ffff:".length);
    if (/^\d+\.\d+\.\d+\.\d+$/.test(tail)) return isPrivateV4(tail);
    const last = tail.split(":").pop() ?? "";
    const v4 = mappedV4(last);
    return v4 ? isPrivateV4(v4) : true;
  }
  return false;
}
