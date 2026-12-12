import { parseExpr } from "./parse";

/**
 * A line with two or more = whose every piece is a readable expression: = used as "gives".
 * @spec T-CHAIN
 */
export function isEqualsChain(text: string): boolean {
  const parts = text.split("=");
  if (parts.length < 3) return false;
  try {
    for (const p of parts) parseExpr(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * A true chain, the way Grade 8s simplify an answer ("x = 8/4 = 2"): every piece after the first has the same value,
 * so the line means "first = last". Returns that equation, or null when the pieces differ (equals as "answer").
 */
// @spec T-CHAIN
export function collapseChain(text: string): string | null {
  const parts = text.split("=");
  if (parts.length < 3) return null;
  try {
    const vals = parts.slice(1).map((p) => parseExpr(p));
    const last = vals[vals.length - 1]!;
    if (!vals.every((v) => v.a.eq(last.a) && v.b.eq(last.b))) return null;
    return `${parts[0]!.trim()} = ${parts[parts.length - 1]!.trim()}`;
  } catch {
    return null;
  }
}
