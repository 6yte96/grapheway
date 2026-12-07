/**
 * One robots.txt rule against one URL path.
 *
 * RFC 9309 semantics: `*` matches any sequence of characters, a trailing `$`
 * anchors the end, and a rule without `$` is a prefix match. Matching is
 * case-sensitive because URL paths are. This one matcher is shared by the
 * probe crawler and the audit reader so the two cannot drift (BUG-12).
 *
 * Not exported from `core/index.ts`: it is an internal helper, not part of
 * the stable package surface.
 */

/** Escape the regex metacharacters a literal robots path may contain. */
function escapeLiteral(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function matchesRobotsPath(rulePath: string, path: string): boolean {
  if (!rulePath) return false;
  const anchored = rulePath.endsWith("$");
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  let pattern = "^";
  let cursor = 0;
  for (;;) {
    const star = body.indexOf("*", cursor);
    const literal = star === -1 ? body.slice(cursor) : body.slice(cursor, star);
    pattern += escapeLiteral(literal);
    if (star === -1) break;
    pattern += ".*";
    cursor = star + 1;
  }
  if (anchored) pattern += "$";
  return new RegExp(pattern).test(path);
}
