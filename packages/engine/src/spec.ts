import { type Lin, lin, linAdd, linScale } from "./linear";
import { Q } from "./rational";

/** A term of a structured equation. Integer coefficients; fractions only as `fx`. */
export type Atom = { k: "x"; c: number } | { k: "n"; c: number };
export type Term = Atom | { k: "br"; m: number; inner: readonly Atom[] } | { k: "fx"; c: number; d: number };
export type Side = readonly Term[];
export interface Eq {
  L: Side;
  R: Side;
}

const sgn = (t: Term): number => ((t.k === "br" ? t.m : t.c) < 0 ? -1 : 1);

function body(t: Term): string {
  switch (t.k) {
    case "x":
      return Math.abs(t.c) === 1 ? "x" : `${Math.abs(t.c)}x`;
    case "n":
      return String(Math.abs(t.c));
    case "br":
      return `${Math.abs(t.m) === 1 ? "" : Math.abs(t.m)}(${renderSide(t.inner)})`;
    case "fx":
      return Math.abs(t.c) === 1 ? `x/${t.d}` : `(${Math.abs(t.c)}x)/${t.d}`;
  }
}

/** "4x + 7", "10 - (x - 3)", "(2x)/3 + 1"; an empty side renders as "0". */
export function renderSide(side: Side): string {
  if (side.length === 0) return "0";
  return side
    .map((t, i) => {
      const neg = sgn(t) < 0;
      return i === 0 ? `${neg ? "-" : ""}${body(t)}` : ` ${neg ? "-" : "+"} ${body(t)}`;
    })
    .join("");
}

export const renderEq = (e: Eq): string => `${renderSide(e.L)} = ${renderSide(e.R)}`;

export function evalSide(side: Side): Lin {
  let acc = lin(0, 0);
  for (const t of side) {
    const v: Lin =
      t.k === "x" ? lin(t.c, 0) : t.k === "n" ? lin(0, t.c) : t.k === "fx" ? lin(Q.of(t.c, t.d), 0) : linScale(evalSide(t.inner), Q.of(t.m));
    acc = linAdd(acc, v);
  }
  return acc;
}

export const atoms = (side: Side): Atom[] => side.filter((t): t is Atom => t.k === "x" || t.k === "n");
