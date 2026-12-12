import { type OpPart, type TermSpan, parseOpRow, splitTerms } from "@mf/engine";
import { InkMath } from "./InkMath";
import { sideWithPiece } from "./MathPiece";
import { TypedMath } from "./TypedMath";
import type { WorkRow } from "./Working";

/**
 * A both-sides row (SPEC 2a, G-OPS), drawn as written: the left part under the left side of the equation above,
 * the right part under its right side, each centred on the term it acts on. The equation above is laid out again
 * invisibly in the same cells, so the parts land exactly under its terms and the "=" column is shared.
 */

/** Where a part sits: on a term of that side, on the whole side (× and ÷), or past the end (nothing to match). */
type Target = { start: number; end: number } | "end";

function targetFor(part: OpPart, terms: TermSpan[], whole: { start: number; end: number }): Target {
  if (part.kind === "*" || part.kind === "/") return whole;
  const isX = !part.amount.a.isZero();
  const t = terms.find((u) => !u.value.a.isZero() === isX);
  return t ? { start: t.start, end: t.end } : "end";
}

const partMath = (p: OpPart, ink?: number) => (ink === undefined ? <TypedMath text={p.text} /> : <InkMath text={p.text} seed={ink} />);

function TypedSide({ line, side, part, ink }: { line: string; side: "lhs" | "rhs"; part: OpPart | null; ink?: number }) {
  const eqAt = line.indexOf("=");
  const [from, to] = side === "lhs" ? [0, eqAt] : [eqAt + 1, line.length];
  const text = line.slice(from, to);
  const lead = text.length - text.trimStart().length;
  const trimmed = text.trim();
  const ghost = <TypedMath text={trimmed} />;
  if (!part) return <span className="op-side">{ghost}</span>;
  const terms = (splitTerms(line) ?? []).filter((t) => t.side === side);
  const at = targetFor(part, terms, { start: from + lead, end: from + lead + trimmed.length });
  const shown = <span className="op-part" data-op-part={side}>{partMath(part, ink)}</span>;
  if (at === "end")
    return (
      <span className="op-side op-anchor-end" data-end={side}>
        {ghost}
        <span className={`op-part op-out-${side}`} data-op-part={side}>{partMath(part, ink)}</span>
      </span>
    );
  return <span className="op-side">{sideWithPiece(trimmed, from + lead, at.start, at.end, "op-anchor", shown)}</span>;
}

/** Handwriting: the side is one drawing, so the part is centred at its term's place along the side's characters. */
function InkSide({ line, side, part, seed, partSeed }: { line: string; side: "lhs" | "rhs"; part: OpPart | null; seed: number; partSeed: number }) {
  const eqAt = line.indexOf("=");
  const [from, to] = side === "lhs" ? [0, eqAt] : [eqAt + 1, line.length];
  const raw = line.slice(from, to);
  const lead = raw.length - raw.trimStart().length;
  const text = raw.trim();
  const ghost = <InkMath text={text} seed={seed + (side === "lhs" ? 0 : 2)} />;
  if (!part) return <span className="op-side">{ghost}</span>;
  const terms = (splitTerms(line) ?? []).filter((t) => t.side === side);
  const at = targetFor(part, terms, { start: from + lead, end: from + lead + text.length });
  if (at === "end")
    return (
      <span className="op-side op-anchor-end">
        {ghost}
        <span className={`op-part op-out-${side}`} data-op-part={side}>{partMath(part, partSeed + (side === "lhs" ? 0 : 3))}</span>
      </span>
    );
  const centre = ((at.start + at.end) / 2 - from - lead) / Math.max(1, text.length);
  return (
    <span className="op-side op-ink">
      {ghost}
      <span className="op-part" data-op-part={side} style={{ left: `${(centre * 100).toFixed(1)}%` }}>{partMath(part, partSeed + (side === "lhs" ? 0 : 3))}</span>
    </span>
  );
}

/** Whether a line can be split into terms; an unreadable line above must not break the page. */
function readable(line: string): boolean {
  if (!line.includes("=")) return false;
  try {
    return splitTerms(line) !== null;
  } catch {
    return false;
  }
}

/** The row's three cells. `above` is the equation the row acts on (the nearest equation line, or the problem). */
// @spec G-OPS
export function opRow(key: string, above: string, text: string, ink?: { above?: number; part: number }): WorkRow {
  const row = parseOpRow(text);
  // The row is drawn against the line above; when that line can't be read (a typo, "4x - 1 = 8x -") the row is plain text.
  if (!row) return { key, lhs: <TypedMath text={text} />, eq: null, rhs: null, op: true };
  // G-KEEP: still its two parts, one each side of the hidden = column, so ×2×2 never reads as one product.
  if (!readable(above))
    return { key, lhs: row.left ? <TypedMath text={row.left.text} /> : null, eq: <span className="op-side">=</span>, rhs: row.right ? <TypedMath text={row.right.text} /> : null, op: true };
  // A lone part sits under the side it matches; with nothing to match it sits on the left.
  let { left, right } = row;
  if (left && !right) {
    const terms = splitTerms(above) ?? [];
    const isX = !left.amount.a.isZero();
    const onLeft = terms.some((t) => t.side === "lhs" && !t.value.a.isZero() === isX);
    const onRight = terms.some((t) => t.side === "rhs" && !t.value.a.isZero() === isX);
    if (onRight && !onLeft) [left, right] = [null, left];
  }
  const Side = (side: "lhs" | "rhs", part: OpPart | null) =>
    ink?.above === undefined ? (
      <TypedSide line={above} side={side} part={part} ink={ink?.part} />
    ) : (
      <InkSide line={above} side={side} part={part} seed={ink.above} partSeed={ink.part} />
    );
  return { key, lhs: Side("lhs", left), eq: <span className="op-side">=</span>, rhs: Side("rhs", right), op: true };
}
