import { type Rng, makeRng } from "./rng";
import type { Pair } from "./system";

/** Add or subtract straight away, or put one equation into the other. */
export type PairKind = "cancel" | "alone";

export interface PairProblem {
  readonly pair: Pair;
  readonly kind: PairKind;
  readonly x: number;
  readonly y: number;
}

/** "3x", "x", "-x", "+ 2y", "- y". */
function term(c: number, letter: string, first: boolean): string {
  const size = Math.abs(c) === 1 && letter ? "" : String(Math.abs(c));
  const sign = first ? (c < 0 ? "-" : "") : c < 0 ? " - " : " + ";
  return `${sign}${size}${letter}`;
}

/** The biggest number standing on its own, so the arithmetic never gets in the way of the method. */
const MAX = 30;
const allowed = (c: number): boolean => c !== 0 && Math.abs(c) <= MAX;

const standard = (a: number, b: number, c: number): string => `${term(a, "x", true)}${term(b, "y", false)} = ${c}`;

function cancelPair(rng: Rng, x: number, y: number): Pair | null {
  const [a, b, d, e] = [rng.int(1, 4), rng.nz(-4, 4), rng.int(1, 4), rng.nz(-4, 4)];
  const [c, f] = [a * x + b * y, d * x + e * y];
  if (a * e === b * d || (a !== d && Math.abs(b) !== Math.abs(e))) return null;
  return !allowed(c) || !allowed(f) ? null : [standard(a, b, c), standard(d, e, f)];
}

function alonePair(rng: Rng, x: number, y: number): Pair | null {
  const yAlone = rng.chance(0.7);
  const m = rng.pick([1, 2, 3, -1, -2]);
  const [from, to] = yAlone ? [x, y] : [y, x];
  const c = to - m * from;
  const [a, b] = [rng.int(1, 4), rng.nz(-3, 3)];
  const f = a * x + b * y;
  // a·x + b·y with y = m·x + c leaves (a + b·m)·x; it must not vanish, or there is no single answer
  if (!allowed(c) || !allowed(f) || (yAlone ? a + b * m : a * m + b) === 0) return null;
  const alone = `${yAlone ? "y" : "x"} = ${term(m, yAlone ? "x" : "y", true)}${term(c, "", false)}`;
  const other = standard(a, b, f);
  return rng.chance(0.75) ? [alone, other] : [other, alone];
}

/**
 * A two-equation problem, reproducible from its seed. The answers are whole numbers from -6 to 6, never 0 and never
 * equal, and no equation has a 0 on its own: in those cases a wrong method can land on a true line by luck.
 */
// @spec SOE-MAKE
export function makePair(seed: number): PairProblem {
  const rng = makeRng(seed);
  const kind: PairKind = rng.chance(0.5) ? "cancel" : "alone";
  for (;;) {
    const [x, y] = [rng.nz(-6, 6), rng.nz(-6, 6)];
    if (x === y) continue;
    const pair = kind === "cancel" ? cancelPair(rng, x, y) : alonePair(rng, x, y);
    if (pair) return { pair, kind, x, y };
  }
}
