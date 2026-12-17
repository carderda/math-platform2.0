import { NonLinearError, type Algebra, ParseError, parseSides } from "./parse";
import { Q } from "./rational";

/**
 * Two equations in x and y (M11). Both letters are kept; nothing is swapped. A line is right if it is true at the
 * answer. The answer is one point, so a line is true there exactly when it can be made from the two given equations.
 */

/** x·x + y·y + k with exact coefficients. */
export interface Lin2 {
  readonly x: Q;
  readonly y: Q;
  readonly k: Q;
}

const lin2 = (x: Q, y: Q, k: Q): Lin2 => ({ x, y, k });
const isNumber = (p: Lin2): boolean => p.x.isZero() && p.y.isZero();
const scale = (p: Lin2, q: Q): Lin2 => lin2(p.x.mul(q), p.y.mul(q), p.k.mul(q));
const sub2 = (p: Lin2, q: Lin2): Lin2 => lin2(p.x.sub(q.x), p.y.sub(q.y), p.k.sub(q.k));

const TWO_LETTERS: Algebra<Lin2> = {
  letters: "xy",
  num: (v) => lin2(Q.ZERO, Q.ZERO, v),
  letter: (c) => (c === "x" ? lin2(Q.ONE, Q.ZERO, Q.ZERO) : lin2(Q.ZERO, Q.ONE, Q.ZERO)),
  add: (p, q) => lin2(p.x.add(q.x), p.y.add(q.y), p.k.add(q.k)),
  sub: sub2,
  neg: (p) => scale(p, Q.of(-1)),
  mul: (p, q) => {
    if (isNumber(p)) return scale(q, p.k);
    if (isNumber(q)) return scale(p, q.k);
    throw new NonLinearError("product of two expressions containing letters");
  },
  div: (p, q) => {
    if (!isNumber(q)) throw new NonLinearError("division by an expression containing letters");
    if (q.k.isZero()) throw new RangeError("division by zero");
    return scale(p, Q.ONE.div(q.k));
  },
};

export type Letter2 = "x" | "y";
export type Pair = readonly [string, string];
export interface Point {
  readonly x: Q;
  readonly y: Q;
}

/** One equation with everything on the left: x·x + y·y + k = 0. */
export const parseLine2 = (text: string): Lin2 => {
  const { lhs, rhs } = parseSides(text, TWO_LETTERS);
  return sub2(lhs, rhs);
};

const isTrueAt = (p: Lin2, at: Point): boolean => p.x.mul(at.x).add(p.y.mul(at.y)).add(p.k).isZero();

/** The one answer of two equations. Throws ParseError when there isn't exactly one. */
export function solvePair(pair: Pair): Point {
  const [p, q] = [parseLine2(pair[0]), parseLine2(pair[1])];
  const det = p.x.mul(q.y).sub(p.y.mul(q.x));
  if (det.isZero()) throw new ParseError("These two equations don't have exactly one answer.");
  return { x: p.y.mul(q.k).sub(q.y.mul(p.k)).div(det), y: p.k.mul(q.x).sub(q.k.mul(p.x)).div(det) };
}

/** A value written for a letter: "x = 3" or "3 = x". `simple` is false for x = 6/2, which still needs simplifying. */
export interface Value {
  readonly letter: Letter2;
  readonly value: Q;
  readonly simple: boolean;
}

function valueIn(text: string): Value | null {
  const sides = text.split("=").map((t) => t.trim().replace(/[−–—]/g, "-"));
  if (sides.length !== 2) return null;
  const at = sides.findIndex((t) => /^[xy]$/i.test(t));
  if (at < 0) return null;
  const number = sides[1 - at]!;
  // A number or a fraction. "y = 2(2) - 1" is working on the way to a value, not a value yet.
  if (!/^[+-]?\s*(\d+\.?\d*|\.\d+)(\s*[/÷]\s*-?\s*\d+)?$/.test(number)) return null;
  const { lhs, rhs } = parseSides(text, TWO_LETTERS);
  const value = (at === 0 ? rhs : lhs).k;
  const plain = number.replace(/\s/g, "").replace(/÷/g, "/");
  return { letter: sides[at]!.toLowerCase() as Letter2, value, simple: plain === value.toString() || !plain.includes("/") };
}

export type PairStep =
  | { kind: "unclear"; reason: string }
  | {
      kind: "eq";
      verdict: "ok" | "wrong";
      /** Not true, but it follows from an earlier wrong line (and at most one other line above). */
      followThrough: boolean;
      values: Value[];
    };

export interface PairResult {
  readonly answer: Point;
  readonly steps: PairStep[];
  /** The first line that isn't true (1-based), or null. */
  readonly firstWrong: number | null;
  /** Letters with no value yet. */
  readonly missing: Letter2[];
  /** Letters whose latest value still needs simplifying. */
  readonly unsimplified: Letter2[];
  /** Every line can be read and is right, and both letters have a simplified value. */
  readonly solved: boolean;
}

/** True when `line` is a combination of `p` and `q` (as rows x, y, k). */
function comesFrom(line: Lin2, p: Lin2, q: Lin2): boolean {
  const c = { x: p.y.mul(q.k).sub(p.k.mul(q.y)), y: p.k.mul(q.x).sub(p.x.mul(q.k)), k: p.x.mul(q.y).sub(p.y.mul(q.x)) };
  if (c.x.isZero() && c.y.isZero() && c.k.isZero()) return multipleOf(line, p) || multipleOf(line, q);
  return line.x.mul(c.x).add(line.y.mul(c.y)).add(line.k.mul(c.k)).isZero();
}

const multipleOf = (a: Lin2, b: Lin2): boolean =>
  a.x.mul(b.y).eq(a.y.mul(b.x)) && a.x.mul(b.k).eq(a.k.mul(b.x)) && a.y.mul(b.k).eq(a.k.mul(b.y));

/** "x = 3, y = 2" and "x = 3 and y = 2" are two equations on one line; anything else is one. */
const parts = (text: string): string[] => {
  const ps = text.split(/,|;|\band\b/i).map((t) => t.trim());
  return ps.length === 2 && ps.every((t) => /=/.test(t)) ? ps : [text];
};

// @spec SOE-MARK
export function gradePair(pair: Pair, lines: readonly string[]): PairResult {
  const answer = solvePair(pair);
  const above: { line: Lin2; right: boolean }[] = pair.map((t) => ({ line: parseLine2(t), right: true }));
  const latest = new Map<Letter2, Value>();
  const steps = lines.map((text): PairStep => {
    let read: Lin2[];
    let values: Value[];
    try {
      const ps = parts(text);
      read = ps.map(parseLine2);
      values = ps.flatMap((p) => valueIn(p) ?? []);
    } catch (e) {
      return { kind: "unclear", reason: (e as Error).message };
    }
    const wrong = read.filter((l) => !isTrueAt(l, answer));
    const followThrough = wrong.length > 0 && wrong.every((l) => above.some((w) => !w.right && !isNumber(w.line) && above.some((o) => comesFrom(l, w.line, o.line))));
    for (const l of read) above.push({ line: l, right: !wrong.includes(l) });
    for (const v of values) latest.set(v.letter, v);
    return { kind: "eq", verdict: wrong.length ? "wrong" : "ok", followThrough, values };
  });
  const firstWrong = steps.findIndex((s) => s.kind === "eq" && s.verdict === "wrong");
  const missing = (["x", "y"] as const).filter((c) => !latest.has(c));
  const unsimplified = (["x", "y"] as const).filter((c) => latest.get(c)?.simple === false);
  return {
    answer,
    steps,
    firstWrong: firstWrong < 0 ? null : firstWrong + 1,
    missing,
    unsimplified,
    solved: missing.length === 0 && unsimplified.length === 0 && steps.every((s) => s.kind === "eq" && s.verdict === "ok"),
  };
}
