import type { ReactNode } from "react";
import { TypedMath } from "./TypedMath";
import type { WorkRow } from "./Working";

/** One side of a line as typed maths, with [start, end) of the whole line wrapped in `cls` (for the fades). */
export function sideWithPiece(text: string, offset: number, start: number, end: number, cls: string, inner?: ReactNode) {
  const a = Math.max(0, start - offset);
  const b = Math.min(text.length, end - offset);
  if (b <= 0 || a >= text.length || a >= b) return <TypedMath text={text} />;
  const mid = text.slice(a, b).trim();
  // A binary sign at the start of the piece keeps its operator spacing (TypedMath would read it as unary).
  const binary = /^[+\-−]\s*/.exec(mid) && text.slice(0, a).trim() ? /^[+\-−]\s*/.exec(mid) : null;
  return (
    <>
      <TypedMath text={text.slice(0, a)} />
      <span className={cls}>
        {binary ? <span className="tm-op">{binary[0].trim().replace("-", "−")}</span> : null}
        <TypedMath text={binary ? mid.slice(binary[0].length) : mid} />
        {inner}
      </span>
      <Rest text={text.slice(b)} />
    </>
  );
}

/** What follows the piece: a leading sign there is binary too (TypedMath alone would read it as unary and drop its spacing). */
function Rest({ text }: { text: string }) {
  const op = /^\s*([+\-−])\s*/.exec(text);
  if (!op) return <TypedMath text={text} />;
  return (
    <>
      <span className="tm-op">{op[1]!.replace("-", "−")}</span>
      <TypedMath text={text.slice(op[0].length)} />
    </>
  );
}

export function pieceRow(key: string, line: string, start: number, end: number, cls: string): WorkRow {
  const eqAt = line.indexOf("=");
  if (eqAt < 0) return { key, lhs: <TypedMath text={line} />, eq: null, rhs: null };
  return {
    key,
    lhs: sideWithPiece(line.slice(0, eqAt), 0, start, end, cls),
    eq: "=",
    rhs: sideWithPiece(line.slice(eqAt + 1), eqAt + 1, start, end, cls),
  };
}

/** A whole line inline ("lhs = rhs"), with [start, end) wrapped in `cls` (the teacher's red wrong term). */
export function MathLine({ text, hl, cls = "red-term" }: { text: string; hl?: { start: number; end: number } | null; cls?: string }) {
  const eqAt = text.indexOf("=");
  const [s, e] = hl ? [hl.start, hl.end] : [0, 0];
  if (eqAt < 0) return <span className="mline">{sideWithPiece(text, 0, s, e, cls)}</span>;
  return (
    <span className="mline">
      {sideWithPiece(text.slice(0, eqAt), 0, s, e, cls)}
      <span className="tm-op"> = </span>
      {sideWithPiece(text.slice(eqAt + 1), eqAt + 1, s, e, cls)}
    </span>
  );
}
