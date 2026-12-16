import { letterOf, nameLetter, swapLetter } from "./letter";
import { type Lin, NonLinearError, lin, linAdd, linScale } from "./linear";
import { collapseChain, isEqualsChain } from "./chain";
import { type Equation, ParseError, parseEquation, parseExpr } from "./parse";
import { Q } from "./rational";
import { type Solution, isSolvedForm, sameSolution, solveEquation } from "./solve";
import { splitTerms } from "./term";

/**
 * The step grader (SPEC section 2a, Grade 8): a working is equation lines and both-sides rows. Each move on both
 * sides needs its row; the rows are marked on their own; "right" and "finished" are separate verdicts.
 * Pure and deterministic. It is the only grader: `checkSolution` (classifier, eval) reads its verdicts (G-ONE).
 */

export type OpKind = "+" | "-" | "*" | "/";

/** One part of a both-sides row, as written: "-8x", "+ 1", "÷ (−4)". */
export interface OpPart {
  text: string;
  kind: OpKind;
  /** The operand as written: 8x for "-8x", −4 for "÷ −4". */
  amount: Lin;
}

/** A both-sides row: what was done to the left side and to the right side (null when that side has nothing). */
export interface OpRow {
  left: OpPart | null;
  right: OpPart | null;
}

const OP_CHAR = /[+\-−–—×·*÷/]/;
const kindOf = (c: string): OpKind => (/[×·*]/.test(c) ? "*" : /[÷/]/.test(c) ? "/" : c === "+" ? "+" : "-");

/**
 * Reads a both-sides row: one or two parts, each an operation and an amount, with no "=". Null when the line
 * is not one (it has "=", does not start with an operation, has three parts, or multiplies by an x-term).
 */
// @spec G-OPS
export function parseOpRow(src: string): OpRow | null {
  if (src.includes("=")) return null;
  const s = src;
  const parts: OpPart[] = [];
  let i = 0;
  const ws = () => {
    while (i < s.length && /\s/.test(s[i]!)) i++;
  };
  ws();
  while (i < s.length) {
    if (!OP_CHAR.test(s[i]!)) return null;
    const start = i;
    const kind = kindOf(s[i]!);
    i++;
    ws();
    let operand: string;
    if (s[i] === "(") {
      const close = s.indexOf(")", i);
      if (close < 0) return null;
      operand = s.slice(i + 1, close);
      i = close + 1;
    } else {
      // × and ÷ take a fraction written without spaces as one amount: ×3/2 is × (3/2); "/4 /4" is still two parts.
      const frac = kind === "*" || kind === "/" ? /^[+\-−–—]?\s*\d+(\.\d+)?\/\d+(?![\d.xX])/.exec(s.slice(i)) : null;
      // + and − take a fraction term written without spaces (8.EE.C.7b): −x/4, −3x/4, −1/4x, +1/2.
      const xOver = kind === "+" || kind === "-" ? /^[+\-−–—]?\s*(\d+)?[xX]\/\d+(?![\d.xX])/.exec(s.slice(i)) : null;
      const overX = kind === "+" || kind === "-" ? /^([+\-−–—]?)\s*(\d+\/\d+)([xX]?)(?![\d.])/.exec(s.slice(i)) : null;
      const m = frac ?? xOver ?? overX ?? /^[+\-−–—]?\s*(\d+(\.\d+)?)?\s*[xX]?/.exec(s.slice(i))!;
      // "1/4x" is a quarter of x, not 1 over 4x.
      operand = m === overX && overX[3] ? `${overX[1]}(${overX[2]})x` : m[0];
      i += m[0].length;
    }
    if (!/[\dxX]/.test(operand)) return null;
    let amount: Lin;
    try {
      amount = parseExpr(operand);
    } catch {
      return null;
    }
    if ((kind === "*" || kind === "/") && !amount.a.isZero()) return null;
    parts.push({ text: s.slice(start, i).trim(), kind, amount });
    ws();
  }
  // Two moves in one row ("-4x + 9  -4x + 9"): the same terms twice, read as one part per side.
  if (parts.length >= 4 && parts.length % 2 === 0 && parts.every((p) => p.kind === "+" || p.kind === "-")) {
    const h = parts.length / 2;
    const signed = (p: OpPart): Lin => (p.kind === "+" ? p.amount : lin(p.amount.a.neg(), p.amount.b.neg()));
    const sum = (ps: OpPart[]): Lin => ps.map(signed).reduce((acc, v) => linAdd(acc, v), lin(0, 0));
    const L = parts.slice(0, h), R = parts.slice(h);
    const mk = (ps: OpPart[]): OpPart => ({ text: ps.map((p) => p.text).join(" "), kind: "+", amount: sum(ps) });
    return { left: mk(L), right: mk(R) };
  }
  if (parts.length === 0 || parts.length > 2) return null;
  return parts.length === 2 ? { left: parts[0]!, right: parts[1]! } : { left: parts[0]!, right: null };
}

export type Effect = { add: Lin } | { scale: Q };

const effectOf = (p: OpPart): Effect | null => {
  if (p.kind === "+") return { add: p.amount };
  if (p.kind === "-") return { add: lin(p.amount.a.neg(), p.amount.b.neg()) };
  const k = p.amount.b;
  if (k.isZero()) return null;
  return { scale: p.kind === "*" ? k : Q.ONE.div(k) };
};

const linEq = (p: Lin, q: Lin): boolean => p.a.eq(q.a) && p.b.eq(q.b);
const sameEffect = (e: Effect, f: Effect): boolean =>
  "add" in e ? "add" in f && linEq(e.add, f.add) : "scale" in f && e.scale.eq(f.scale);

const apply = (eq: Equation, e: Effect): Equation =>
  "add" in e ? { lhs: linAdd(eq.lhs, e.add), rhs: linAdd(eq.rhs, e.add) } : { lhs: linScale(eq.lhs, e.scale), rhs: linScale(eq.rhs, e.scale) };

const mag = (q: Q): Q => (q.sign() < 0 ? q.neg() : q);
const showNum = (q: Q): string => (q.sign() < 0 ? `(−${q.neg()})` : `${q}`);
/** A term as it sits in a line, no leading +: "8x", "−3", "x/2", "−x/4", "(2/3)x". */
export const plainTerm = (v: Lin): string => {
  const c = v.a.isZero() ? v.b : v.a;
  const neg = c.sign() < 0 ? "−" : "";
  const m = mag(c);
  if (v.a.isZero()) return `${neg}${m}`;
  if (m.eq(Q.ONE)) return `${neg}x`;
  if (m.isInt()) return `${neg}${m}x`;
  const inv = Q.ONE.div(m);
  return inv.isInt() ? `${neg}x/${inv}` : `${neg}(${m})x`;
};
const showTerm = (v: Lin): string => {
  const c = v.a.isZero() ? v.b : v.a;
  const body = v.a.isZero() ? `${mag(c)}` : mag(c).eq(Q.ONE) ? "x" : `${mag(c)}x`;
  return `${c.sign() < 0 ? "−" : "+"}${body}`;
};

/**
 * Why a row is the wrong opposite: the term added again the way it already is (+8x on 8x), the wrong operation on
 * an x term (−3 on 3x, ×3 on 3x, ÷4 on −4x), or a number undone the wrong way (÷3 on +3, +1 where +9 was needed).
 */
export type WrongOp = "same-term" | "inverse" | "number";

/**
 * What a right-on-both-sides move does for this equation (Grade 8: every move should undo something).
 * "useful": it cancels a term or makes progress; "extra": it cancels nothing; "wrong-op": it is aimed at a term
 * but uses the wrong opposite, with the move that would undo that term.
 */
// @spec G-EXTRA
export function judgeMove(eq: Equation, e: Effect): { kind: "useful" } | { kind: "extra" } | { kind: "wrong-op"; undo: string; why: WrongOp; aimed: string } {
  const sides = [eq.lhs, eq.rhs];
  if ("add" in e) {
    const v = e.add;
    if (!v.a.isZero() && !v.b.isZero()) {
      // Two moves at once: useful if either part cancels a term.
      const cancels = sides.some((s) => (!s.a.isZero() && s.a.add(v.a).isZero()) || (!s.b.isZero() && s.b.add(v.b).isZero()));
      return cancels ? { kind: "useful" } : { kind: "extra" };
    }
    const isX = !v.a.isZero();
    // Cancels a term of its kind on some side: the normal move.
    if (sides.some((s) => (isX ? !s.a.isZero() && s.a.add(v.a).isZero() : !s.b.isZero() && s.b.add(v.b).isZero()))) return { kind: "useful" };
    // The same term again (adds +8x where 8x is): the right term, the wrong way.
    const same = sides.find((s) => (isX ? !s.a.isZero() && s.a.eq(v.a) : !s.b.isZero() && s.b.eq(v.b)));
    if (same) return { kind: "wrong-op", undo: showTerm(lin(v.a.neg(), v.b.neg())), why: "same-term", aimed: plainTerm(v) };
    // A number equal to a coefficient, on a side with x and no number (3x = 24 with −3): undo × by ÷.
    if (!isX) {
      const coef = sides.find((s) => !s.a.isZero() && s.b.isZero() && !mag(s.a).eq(Q.ONE) && mag(s.a).eq(mag(v.b)));
      if (coef) return { kind: "wrong-op", undo: `÷ ${showNum(coef.a)}`, why: "inverse", aimed: plainTerm(lin(coef.a, 0)) };
    }
    return { kind: "extra" };
  }
  const k = e.scale;
  for (const s of sides) {
    if (s.a.isZero() || !s.b.isZero() || mag(s.a).eq(Q.ONE)) continue;
    // ×3 on 3x, or ÷2 on x/2 (× ½ on ½x): the operation x already has, done again.
    if (!k.eq(s.a)) continue;
    return { kind: "wrong-op", undo: s.a.isInt() ? `÷ ${showNum(s.a)}` : `× ${showNum(Q.ONE.div(s.a))}`, why: "inverse", aimed: plainTerm(lin(s.a, 0)) };
  }
  // G-EXTRA (round 3): × or ÷ is useful when it leaves x with coefficient ±1, clears fractions, or divides out a
  // common factor; anything else (×2 on 2x = −8, the first half of a ×2 ÷2 detour) is an extra move.
  const after = apply(eq, e);
  const ints = (q: Equation): boolean => [q.lhs.a, q.lhs.b, q.rhs.a, q.rhs.b].every((v) => v.isInt());
  if (sides.some((s) => !s.a.isZero() && mag(s.a.mul(k)).eq(Q.ONE))) return { kind: "useful" };
  if (!ints(eq) && ints(after)) return { kind: "useful" };
  if (mag(k).sub(Q.ONE).sign() < 0 && ints(after)) return { kind: "useful" };
  return { kind: "extra" };
}

/**
 * The one move done to both sides that turns one equation into the other, side for side (no swap), or null when it
 * takes more than one: c·(each side) + v with c = 1 and one term in v (a term added), or v = 0 (× a number).
 */
function oneMove(from: Equation, to: Equation): Effect | null {
  const d1 = lin(from.lhs.a.sub(from.rhs.a), from.lhs.b.sub(from.rhs.b));
  const d2 = lin(to.lhs.a.sub(to.rhs.a), to.lhs.b.sub(to.rhs.b));
  const c = !d1.a.isZero() ? d2.a.div(d1.a) : !d1.b.isZero() ? d2.b.div(d1.b) : null;
  if (!c || c.isZero() || !linEq(linScale(d1, c), d2)) return null;
  const v = lin(to.lhs.a.sub(from.lhs.a.mul(c)), to.lhs.b.sub(from.lhs.b.mul(c)));
  if (!linEq(linAdd(linScale(from.rhs, c), v), to.rhs)) return null;
  const noAdd = v.a.isZero() && v.b.isZero();
  // One term added (an x-term or a number): −8x and +1 together are two moves, so the line skips one.
  if (c.eq(Q.ONE)) return noAdd || (!v.a.isZero() && !v.b.isZero()) ? null : { add: v };
  return noAdd ? { scale: c } : null;
}

const invert = (e: Effect): Effect => ("add" in e ? { add: lin(e.add.a.neg(), e.add.b.neg()) } : { scale: Q.ONE.div(e.scale) });
const flip = (q: Equation): Equation => ({ lhs: q.rhs, rhs: q.lhs });
const neg = (q: Equation): Equation => ({ lhs: lin(q.lhs.a.neg(), q.lhs.b.neg()), rhs: lin(q.rhs.a.neg(), q.rhs.b.neg()) });
/** The ways a line may be written without a row: as it is, sides swapped, every sign flipped (× (−1)), or both. */
const freeForms = (q: Equation): Equation[] => [q, flip(q), neg(q), neg(flip(q))];

/**
 * THE one-move question (round 3: one routine, not three). The single both-sides move that turns `from` into `to`,
 * allowing the free rewrites (swapping sides, and with `signFlip`, × (−1)), or null when it takes more than one.
 */
export function moveBetween(from: Equation, to: Equation, signFlip = true): Effect | null {
  for (const t of signFlip ? freeForms(to) : [to, flip(to)]) {
    const m = oneMove(from, t);
    if (m) return m;
  }
  return null;
}

/** A row "aimed" at something real: a term it cancels, or the × or ÷ that leaves x with coefficient ±1. */
function aimedMove(eq: Equation, e: Effect): boolean {
  const sides = [eq.lhs, eq.rhs];
  if ("add" in e) {
    const v = e.add;
    if (!v.a.isZero() && !v.b.isZero()) return false;
    return sides.some((s) => (!v.a.isZero() ? !s.a.isZero() && s.a.add(v.a).isZero() : !s.b.isZero() && s.b.add(v.b).isZero()));
  }
  return sides.some((s) => !s.a.isZero() && mag(s.a.mul(e.scale)).eq(Q.ONE));
}
const kindOfEffect = (e: Effect): string => ("scale" in e ? "scale" : e.add.a.isZero() ? "number" : "x");

/**
 * G-ROW (rev 2, round 3): the rows since the last line, and the line under them. When the line is not what the rows
 * give, find the one row that, swapped for a single other move, gives the line: that row is the wrong opposite, with
 * the move that would have worked. Except when that row is itself a right move of another kind (the row says +4,
 * the line divided by 4): then the row is fine and the line just skipped a move, so it gets the gap, not a cross.
 * Only + and − rows are let off like that.
 */
// @spec G-ROW
export function wrongRowAmong(above: Equation, rows: readonly Effect[], line: Equation): { index: number; undo: string; why: WrongOp; aimed: string } | null {
  for (let i = 0; i < rows.length; i++) {
    const before = rows.slice(0, i).reduce(apply, above);
    const target = rows.slice(i + 1).reverse().reduce((q, e) => apply(q, invert(e)), line);
    // No sign flip here: the caller already let "every sign flipped" through, and allowing it again would invent
    // one-move paths a student never took.
    const m = moveBetween(before, target, false);
    const r = rows[i]!;
    if (!m || sameEffect(m, r)) continue;
    // A row that takes away a term it really cancels is right; the line did another kind of move (seed 30). A ×
    // or ÷ row is never let off this way: ÷5 to cancel +5 is the wrong-inverse mistake itself.
    if ("add" in r && kindOfEffect(m) !== kindOfEffect(r) && aimedMove(before, r)) return null;
    if ("add" in m) return { index: i, undo: showTerm(m.add), why: m.add.a.isZero() ? "number" : "inverse", aimed: plainTerm(lin(m.add.a.neg(), m.add.b.neg())) };
    const side = [before.lhs, before.rhs].find((s) => !s.a.isZero() && s.b.isZero() && mag(s.a.mul(m.scale)).eq(Q.ONE));
    const k = Q.ONE.div(m.scale);
    return { index: i, undo: k.isInt() ? `÷ ${showNum(k)}` : `× ${showNum(m.scale)}`, why: "inverse", aimed: side ? plainTerm(lin(side.a, 0)) : "" };
  }
  return null;
}

/** Same sides, or the same sides swapped: collecting, reordering and swapping need no both-sides row. */
const sameUpToSwap = (p: Equation, q: Equation): boolean =>
  (linEq(p.lhs, q.lhs) && linEq(p.rhs, q.rhs)) || (linEq(p.lhs, q.rhs) && linEq(p.rhs, q.lhs));

/**
 * The fewest both-sides moves left to reach "x = c" or "c = x": get x on one side, the number off that side,
 * then the coefficient to 1, keeping x on whichever side is quicker.
 */
// @spec G-EXTRA
export function movesLeft(eq: Equation): number {
  const { a, b } = eq.lhs;
  const { a: c, b: d } = eq.rhs;
  if (a.eq(c)) return a.isZero() ? 0 : 1; // no unique solution: one move takes the x terms away (G-NONE)
  const one = (q: Q) => (q.eq(Q.ONE) ? 0 : 1);
  const keepLeft = (c.isZero() ? 0 : 1) + (b.isZero() ? 0 : 1) + one(a.sub(c));
  const keepRight = (a.isZero() ? 0 : 1) + (d.isZero() ? 0 : 1) + one(c.sub(a));
  return Math.min(keepLeft, keepRight);
}

export type StepGrade =
  | {
      kind: "eq";
      /** "ok": same solution set as the equation before it (follow-through after a mistake), "wrong": not. */
      verdict: "ok" | "wrong";
      followThrough: boolean;
      /** Right, but its sides changed with no both-sides row for that move (G-MOVE). */
      gap: boolean;
      /** For a gap: how many moves the line skipped (at least 1). */
      skipped: number;
      /** A check line: x put back in to test the answer. Right; not part of the solving. */
      check?: boolean;
      /** G-NONE: the answer written in words ("no solution", "all x"). */
      conclusion?: "none" | "all";
      /** = used as "gives" (T-CHAIN): wrong, labelled equals-chain by the checker. */
      chain?: boolean;
      /** Same solution as the line above, but a move written into it is not done to both sides (G-METHOD). */
      badMove?: boolean;
    }
  | {
      kind: "op";
      /** "wrong-op": a real move that undoes the wrong way (3x = 24 with −3, x/2 = 7 with ÷2); see `undo`. */
      verdict: "ok" | "one-side" | "mismatch" | "invalid" | "wrong-op";
      /** For "wrong-op": what undoes the term it was aimed at, as a student would write it ("÷ 3", "× 2", "−8x"). */
      undo?: string;
      wrongOp?: WrongOp;
      /** For "wrong-op": the term the row was aimed at, as written in a line ("3x", "x/2", "−3"). */
      aimed?: string;
      /** Right, but brings the equation no closer to solved (G-EXTRA). */
      extra: boolean;
    }
  | { kind: "unclear"; reason: string; noEquals: boolean };

export type StepState = "solved" | "mistake" | "op-problem" | "gaps" | "simplify" | "unfinished" | "unclear";

export type StepTip =
  | { kind: "collect"; op: string; terms: string; next: string }
  | { kind: "extra"; op: string; used: number; needed: number };

export interface StepResult {
  steps: StepGrade[];
  /** 1-based line of the first wrong equation line, or null. */
  firstMistake: number | null;
  state: StepState;
  /** QUICKER WAY, only when solved (G-TIP). */
  tip: StepTip | null;
  /** First line the screen crosses: a wrong equation line or a wrong-opposite row (G-ONE). */
  firstWrong: number | null;
  /** The last solving line is x alone and a number in simplest form, either side; rows and gaps aside. */
  finished: boolean;
  problemSolution: Solution;
  /** Solution set of the last equation that could be read. */
  finalAnswer: Solution | null;
  /** Nothing crossed or unreadable, finished, and the problem's answer. SOLVED also needs every move shown. */
  correct: boolean;
  /** When not finished: what the missing last line is, x = number, or the answer in words (G-NONE). */
  needs: "x" | "words";
}

/** "x = 2", "-8 = x", "x = 3/2", "x = 2.5": x alone on one side and a number in simplest form on the other. */
// @spec G-UNFINISHED
export function finishedText(line: string): boolean {
  const norm = line.replace(/[−–—]/g, "-").replace(/\s+/g, "");
  const [l, r, extra] = norm.split("=");
  if (l === undefined || r === undefined || extra !== undefined) return false;
  const num = (t: string): boolean => {
    if (/^-?(0|[1-9]\d*)(\.\d*[1-9])?$/.test(t)) return t !== "-0";
    const m = /^-?([1-9]\d*)\/([1-9]\d*)$/.exec(t);
    if (!m) return false;
    const n = BigInt(m[1]!), d = BigInt(m[2]!);
    let [p, q] = [n, d];
    while (q !== 0n) [p, q] = [q, p % q];
    return p === 1n && d > 1n;
  };
  return (/^[xX]$/.test(l) && num(r)) || (/^[xX]$/.test(r) && num(l));
}

const isEqLine = (s: string): boolean => s.includes("=");

/** Phrases a Grade 8 student uses for "no x works" and "every x works", once "x =", "x is", "so" are taken off. */
const NONE_WORDS =
  /^(there (is|are) )?(no|zero)( real)? (solutions?|numbers?|values?( of x)?|x( values?)?|answers?)( (exists?|works?|is true))?$|^(none|nothing)( of them)?( works?)?$|^never( true| works)?$|^(the )?empty set$|^∅$|^\{ ?\}$|^not (true|possible) for any x$/;
const ALL_WORDS =
  /^(all|every|any)( (the )?real)?( (x|numbers?|values?( of x)?|x values?|of them))?( (works?|is true|are (true|solutions?)))?$|^(everything|anything)( works)?$|^infinite(ly many)?( (solutions?|answers?|numbers?))?$|^always( true| works)?$|^(an )?identity$|^((it'?s )?(true|works) )?for (all|every|any) (x|numbers?|values?)$/;

/**
 * G-NONE (8.EE.C.7a) rev 3: the answer written in words once the x terms are gone, "none" or "all", and null for
 * anything else. The one reader for the last line, the tutor's "which x?" question and how a line is drawn. A bare
 * "true" or "false" is not an answer (Carson, 12 Dec 2026); a numbers line said true or false is ("5 = 9 false").
 */
// @spec G-NONE
export function conclusionOf(line: string): "none" | "all" | null {
  let t = line
    .toLowerCase()
    .replace(/[−–—]/g, "-")
    .replace(/[.!]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(so|therefore|answer:?|the answer is),? /, "");
  // A numbers-only line said true or false first ("5 = 9 false", "5 ≠ 9 so no solution", "-8 = -8 true").
  let said: "none" | "all" | null = null;
  const numbers = /^-?\d+(\.\d+)?(\/\d+)? ?(=|≠|!=) ?-?\d+(\.\d+)?(\/\d+)?(?=$|[ ,])/.exec(t);
  if (numbers) {
    if (numbers[3] !== "=") said = "none";
    t = t.slice(numbers[0].length).replace(/^[ ,]+/, "");
    if (!t && !said) return null; // just "5 = 9": a step, not the answer
    const verdict = /^(is )?(not true|false|true)\b[ ,]*(so )?/.exec(t);
    if (verdict) {
      said = verdict[2] === "true" ? "all" : "none";
      t = t.slice(verdict[0].length);
    }
  }
  // A verdict before the answer ("true, all x"); on its own it is no answer (rev 3).
  if (!numbers) t = t.replace(/^(it'?s )?(true|false|not true),? (so )?(?=\S)/, "");
  t = t
    .replace(/^(so|therefore),? /, "")
    .replace(/^x ?(= ?|is |has |can be |could be )/, "")
    .replace(/^(it'?s|it is|the solution is|solutions?:) /, "")
    .trim();
  if (!t) return said;
  if (NONE_WORDS.test(t) || /^no solutions?$/.test(t)) return "none";
  if (ALL_WORDS.test(t) || /^(all|any) real numbers?$/.test(t)) return "all";
  return null;
}

// ---------------------------------------------------------------- moves written into a line (G-INLINE, G-METHOD)

const normOps = (s: string): string => s.replace(/[−–—]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/").trim();
const tryExpr = (s: string): Lin | null => {
  try {
    return parseExpr(s);
  } catch {
    return null;
  }
};
const isNoop = (e: Effect): boolean => ("add" in e ? e.add.a.isZero() && e.add.b.isZero() : e.scale.eq(Q.ONE));

/**
 * Ways one side can be read as "what was there before, then one move": 4 − 2 is 4 then −2, 8/4 is 8 then ÷ 4,
 * 2·7 and 7(2) are 7 then × 2, (2)x/2 is x/2 then × 2.
 */
function sideMoves(side: string): { base: Lin; move: Effect }[] {
  const s = normOps(side);
  const out: { base: Lin; move: Effect }[] = [];
  const push = (base: string, move: Effect) => {
    const b = tryExpr(base);
    if (b && !isNoop(move)) out.push({ base: b, move });
  };
  const num = (t: string): Q | null => {
    const v = tryExpr(t);
    return v && v.a.isZero() && !v.b.isZero() ? v.b : null;
  };
  let depth = 0;
  const add: number[] = [], mul: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (depth === 0 && (c === "+" || c === "-")) {
      const before = s.slice(0, i).trimEnd();
      if (before && !/[+\-*/(]$/.test(before)) add.push(i);
    } else if (depth === 0 && (c === "*" || c === "/")) mul.push(i);
  }
  for (const i of add) {
    const v = tryExpr(s.slice(i));
    if (v) push(s.slice(0, i), { add: v });
  }
  if (add.length) return out;
  if (mul.length) {
    const i = mul[mul.length - 1]!, k = num(s.slice(i + 1));
    if (k) push(s.slice(0, i), s[i] === "/" ? { scale: Q.ONE.div(k) } : { scale: k });
    const j = mul[0]!, k2 = s[j] === "*" ? num(s.slice(0, j)) : null;
    if (k2) push(s.slice(j + 1), { scale: k2 });
  }
  const lead = /^\(\s*(-?[\d.]+)\s*\)(.+)$/.exec(s);
  if (lead && num(lead[1]!)) push(lead[2]!, { scale: num(lead[1]!)! });
  const trail = /^(.+?)\(\s*(-?[\d.]+)\s*\)$/.exec(s);
  if (trail && !/[+\-*/]$/.test(trail[1]!.trim()) && num(trail[2]!)) push(trail[1]!, { scale: num(trail[2]!)! });
  const wrap = /^(-?[\d.]+)\s*\((.+)\)$/.exec(s);
  if (wrap && num(wrap[1]!)) push(wrap[2]!, { scale: num(wrap[1]!)! });
  return out;
}

/** The single moves that turn one side into another: one term added (a number or an x-term), or × a number. */
function singleMoves(from: Lin, to: Lin): Effect[] {
  const out: Effect[] = [];
  const d = lin(to.a.sub(from.a), to.b.sub(from.b));
  if (d.a.isZero() !== d.b.isZero()) out.push({ add: d });
  const k = !from.a.isZero() ? to.a.div(from.a) : !from.b.isZero() && to.a.isZero() ? to.b.div(from.b) : null;
  if (k && !k.isZero() && !k.eq(Q.ONE) && linEq(linScale(from, k), to)) out.push({ scale: k });
  return out;
}

/**
 * The wrong-inverse pattern, read from a move written into one side and what happened to the other side:
 * the coefficient taken away instead of divided (2x = 4 → x = 4 − 2: −2 here, ÷ 2 there), or a number undone by
 * dividing instead of taking it away (x + 4 = 12 → x = 12 ÷ 4). Doubling written as adding (x/2 = 7 → x = 7 + 7)
 * is not it: that is × 2 done right.
 */
const wrongInverse = (shown: { base: Lin; move: Effect }, other: Effect[]): boolean => {
  const m = shown.move;
  if ("add" in m) {
    if (!m.add.a.isZero() || linEq(m.add, shown.base)) return false;
    const c = mag(m.add.b);
    return other.some((o) => "scale" in o && (mag(o.scale).eq(c) || mag(Q.ONE.div(o.scale)).eq(c)));
  }
  return other.some((o) => "add" in o && o.add.a.isZero() && (mag(m.scale).eq(mag(o.add.b)) || mag(Q.ONE.div(m.scale)).eq(mag(o.add.b))));
};

/**
 * Whether a line shows one move done to the equation above it, written into the line ("x = 4 − 2", "4x/4 = 8/4").
 * "consistent": a move shown on a side, and both sides are exactly the line above with that move done (G-INLINE).
 * "inconsistent": the two sides visibly got different moves: both sides show a move and they differ (2x/2 = 4 − 2),
 * or one side shows the wrong-inverse move for what the other side did (x = 4 − 2 under 2x = 4) (G-METHOD).
 * "none": anything else, including a constant that only happens to match (1 − x − 3 = 1 under 1 − (x + 3) = 1)
 * and unusual but valid arithmetic (x = 7 + 7 under x/2 = 7): those get the "what did you do?" gap, not a cross.
 */
// @spec G-METHOD
export function inlineMove(text: string, before: Equation, eq: Equation): "consistent" | "inconsistent" | "none" {
  const sides = text.split("=");
  if (sides.length !== 2) return "none";
  let bad = false;
  for (const [bl, br] of [[before.lhs, before.rhs], [before.rhs, before.lhs]] as const) {
    const lm = sideMoves(sides[0]!).filter((m) => linEq(m.base, bl)).map((m) => m.move);
    const rm = sideMoves(sides[1]!).filter((m) => linEq(m.base, br)).map((m) => m.move);
    if (!lm.length && !rm.length) continue;
    const options = lm.length && rm.length ? lm.filter((m) => rm.some((r) => sameEffect(m, r))) : [...lm, ...rm];
    for (const m of options) {
      const after = apply({ lhs: bl, rhs: br }, m);
      if (linEq(after.lhs, eq.lhs) && linEq(after.rhs, eq.rhs)) return "consistent";
    }
    if (lm.length && rm.length) bad = true;
    else {
      const shown = (lm.length ? sideMoves(sides[0]!).filter((m) => linEq(m.base, bl)) : sideMoves(sides[1]!).filter((m) => linEq(m.base, br)));
      const other = lm.length ? singleMoves(br, eq.rhs) : singleMoves(bl, eq.lhs);
      if (shown.some((m) => wrongInverse(m, other))) bad = true;
      // G-METHOD rev 2: the line is one move from the line above, and the move written in is a misreading of it:
      // × or ÷ written where a term was taken away (x = 8 ÷ 2 under x + 4 = 8), or the coefficient less one taken
      // away to turn 4x into x (x = 4 − 3 under 4x = 4). Doubling and halving written as + and − (7 + 7, 6 − 3)
      // are the right move worked out, so they stay a gap.
      const done = moveBetween({ lhs: bl, rhs: br }, eq, false);
      const coefLessOne = (k: Lin): boolean => !!done && "scale" in done && k.a.isZero() && k.b.add(Q.ONE.div(done.scale)).sub(Q.ONE).isZero();
      if (done && shown.some((m) => ("add" in done ? "scale" in m.move : "add" in m.move && coefLessOne(m.move.add)))) bad = true;
    }
  }
  return bad ? "inconsistent" : "none";
}

/** Every term's sign flipped on both sides (−5 = −x → 5 = x): × (−1), needs no row (G-INLINE). */
const negated = (p: Equation, q: Equation): boolean => {
  const n = (v: Lin) => lin(v.a.neg(), v.b.neg());
  return sameUpToSwap({ lhs: n(p.lhs), rhs: n(p.rhs) }, q);
};

/**
 * G-NONE: an equation with no solution keeps its mismatch (left number minus right, once the x terms match) under
 * + and −, scales it under × and ÷, and flips its sign when the sides swap. 3 = 7 after −2x on 2x + 3 = 2x + 5 is a
 * slip, not a skipped move.
 */
function sameMismatch(eq: Equation, ref: Equation): boolean {
  const d = eq.lhs.b.sub(eq.rhs.b), r = ref.lhs.b.sub(ref.rhs.b);
  const ks: Q[] = [Q.ONE];
  for (const [p, q] of [[eq.lhs.a, ref.lhs.a], [eq.rhs.a, ref.rhs.a], [eq.lhs.a, ref.rhs.a], [eq.rhs.a, ref.lhs.a]] as const) if (!p.isZero() && !q.isZero()) ks.push(p.div(q));
  return ks.some((k) => d.eq(r.mul(k)) || d.eq(r.mul(k).neg()));
}

/** Grades a working (blank lines already removed) against its problem, in whichever one letter the problem uses. */
// @spec V-LETTER
export function gradeSteps(problem: string, lines: readonly string[]): StepResult {
  const letter = letterOf(problem);
  const back = (t: string) => swapLetter(t, letter);
  const g = gradeInX(back(problem), lines.map(back));
  if (letter === "x") return g;
  const steps = g.steps.map((s): StepGrade => {
    if (s.kind === "unclear") return { ...s, reason: nameLetter(s.reason.replace(/"[a-z]"/gi, back), letter) };
    if (s.kind !== "op") return s;
    return { ...s, ...(s.undo !== undefined ? { undo: back(s.undo) } : {}), ...(s.aimed !== undefined ? { aimed: back(s.aimed) } : {}) };
  });
  const tip = g.tip?.kind === "collect" ? { ...g.tip, op: back(g.tip.op), terms: back(g.tip.terms), next: back(g.tip.next) } : g.tip && { ...g.tip, op: back(g.tip.op) };
  return { ...g, steps, tip };
}

// @spec G-MOVE
function gradeInX(problem: string, lines: readonly string[]): StepResult {
  const problemEq = parseEquation(problem);
  const problemSol = solveEquation(problemEq);
  const steps: StepGrade[] = [];
  let prevSol = problemSol;
  /** The previous equation with the rows since it applied; null when a row since it was not a clean move. */
  let expected: Equation | null = problemEq;
  let firstMistake: number | null = null;
  const rows: (OpRow | null)[] = [];
  const eqs: (Equation | null)[] = [];
  /** A wrong-op row came just before: the next equation follows the student's move, so it is not the mistake. */
  let wrongMoveBefore = false;
  /** The last equation line read (the problem at first), and how many rows since it: a move in a line is checked against it too. */
  let lastEq: Equation = problemEq;
  let rowsSince = 0;
  /** G-ROW: the right rows since the last equation line, by line index. */
  let rowsBack: { at: number; e: Effect }[] = [];

  for (const [i, text] of lines.entries()) {
    // G-NONE rev 3: x put back in and said true ("33 = 33 true") after an answer is a check line, not "all x".
    const checkWords = /^\s*(.+?=.+?)\s+(is )?true\.?\s*$/i.exec(text);
    if (checkWords && prevSol.kind === "unique") {
      try {
        const c = parseEquation(checkWords[1]!);
        if (c.lhs.a.isZero() && c.rhs.a.isZero() && c.lhs.b.eq(c.rhs.b)) {
          rows.push(null);
          eqs.push(null);
          steps.push({ kind: "eq", verdict: "ok", followThrough: false, gap: false, skipped: 0, check: true });
          continue;
        }
      } catch {
        // not a numbers line: read below
      }
    }
    const said = conclusionOf(text);
    if (said) {
      // G-NONE: the answer in words. It must agree with the line above; reached with x still there, moves are missing.
      rows.push(null);
      eqs.push(null);
      const sol: Solution = { kind: said };
      const ok = sameSolution(sol, prevSol);
      if (!ok && firstMistake === null) firstMistake = i + 1;
      // x = x (or 3x = 3x) already reads as "every x"; anything else with x in it still has a move to show.
      const xLeft = expected !== null && !(expected.lhs.a.isZero() && expected.rhs.a.isZero()) && !(linEq(expected.lhs, expected.rhs));
      const gap = ok && !wrongMoveBefore && xLeft;
      wrongMoveBefore = false;
      steps.push({ kind: "eq", verdict: ok ? "ok" : "wrong", followThrough: ok && !sameSolution(sol, problemSol), gap, skipped: gap ? Math.max(1, movesLeft(expected!)) : 0, conclusion: said });
      prevSol = sol;
      rowsSince = 0;
      rowsBack = [];
      continue;
    }
    if (isEqLine(text)) {
      rows.push(null);
      let eq: Equation;
      try {
        const chained = collapseChain(text);
        eq = parseEquation(chained ?? text);
        // A chain that changes the answer is = used as "gives": handled as an equals-chain mistake below.
        if (chained && !sameSolution(solveEquation(eq), prevSol)) throw new ParseError("= used as 'gives'");
      } catch (e) {
        if (!(e instanceof ParseError || e instanceof NonLinearError || e instanceof RangeError)) throw e;
        eqs.push(null);
        if (isEqualsChain(text)) {
          // T-CHAIN: = used as "gives" is a mistake, not "can't read"; later lines are judged against the last true equation.
          if (firstMistake === null) firstMistake = i + 1;
          steps.push({ kind: "eq", verdict: "wrong", followThrough: false, gap: false, skipped: 0, chain: true });
          continue;
        }
        steps.push({ kind: "unclear", reason: (e as Error).message, noEquals: false });
        continue;
      }
      // A check: x put back in, no x left, both sides equal ("4(2) - 1 = 8(2) - 9"). Right, and changes nothing.
      // Not when the line above already had every x as its answer: then 6 = 6 is a step (G-NONE).
      if (eq.lhs.a.isZero() && eq.rhs.a.isZero() && eq.lhs.b.eq(eq.rhs.b) && prevSol.kind === "unique") {
        eqs.push(null);
        steps.push({ kind: "eq", verdict: "ok", followThrough: false, gap: false, skipped: 0, check: true });
        continue;
      }
      eqs.push(eq);
      const sol = solveEquation(eq);
      // G-ROW: right rows since the last line, and this line is not what they give (nor that with sides swapped or
      // every sign flipped, which need no row): find the row that should have been another move.
      const notTheRow =
        expected && rowsBack.length && rowsBack.length === rowsSince && !sameUpToSwap(eq, expected) && !negated(eq, expected) && sameSolution(sol, prevSol)
          ? wrongRowAmong(lastEq, rowsBack.map((r) => r.e), eq)
          : null;
      if (notTheRow) {
        steps[rowsBack[notTheRow.index]!.at] = { kind: "op", verdict: "wrong-op", extra: false, undo: notTheRow.undo, wrongOp: notTheRow.why, aimed: notTheRow.aimed };
        wrongMoveBefore = true;
      }
      rowsBack = [];
      const followsWrongMove = wrongMoveBefore;
      wrongMoveBefore = false;
      // G-METHOD: a move written into the line must be done to both sides of the line above (against the rows'
      // result, and against the equation line itself when rows sit between: "÷2 ÷2" then "x = 4 − 2" is still −2).
      const shown = expected && !followsWrongMove ? inlineMove(text, expected, eq) : "none";
      const shownPrev = rowsSince && !followsWrongMove ? inlineMove(text, lastEq, eq) : shown;
      const badMove = !followsWrongMove && sameSolution(sol, prevSol) && (shown === "inconsistent" || (shown !== "consistent" && shownPrev === "inconsistent"));
      // G-NONE: every false line has "no solution", so for those the numbers must also be what the moves give.
      const numbersKept = sol.kind !== "none" || followsWrongMove || sameMismatch(eq, expected ?? lastEq);
      const ok = (sameSolution(sol, prevSol) || followsWrongMove) && !badMove && numbersKept;
      if (!ok && firstMistake === null) firstMistake = i + 1;
      const gap = ok && expected !== null && !sameUpToSwap(eq, expected) && !negated(eq, expected) && shown !== "consistent";
      const skipped = gap && expected ? Math.max(1, movesLeft(expected) - movesLeft(eq)) : 0;
      steps.push({
        kind: "eq",
        verdict: ok ? "ok" : "wrong",
        followThrough: ok && !sameSolution(sol, problemSol),
        gap: gap && !followsWrongMove,
        skipped: followsWrongMove ? 0 : skipped,
        ...(badMove ? { badMove: true } : {}),
      });
      prevSol = sol;
      expected = eq;
      lastEq = eq;
      rowsSince = 0;
      continue;
    }
    eqs.push(null);
    rowsSince++;
    const row = parseOpRow(text);
    rows.push(row);
    if (!row) {
      steps.push({ kind: "unclear", reason: "not an equation or a both-sides step", noEquals: true });
      continue;
    }
    if (!row.left || !row.right) {
      steps.push({ kind: "op", verdict: "one-side", extra: false });
      expected = null;
      continue;
    }
    const l = effectOf(row.left), r = effectOf(row.right);
    if (!l || !r) {
      steps.push({ kind: "op", verdict: "invalid", extra: false });
      expected = null;
      continue;
    }
    if (!sameEffect(l, r)) {
      steps.push({ kind: "op", verdict: "mismatch", extra: false });
      expected = null;
      continue;
    }
    let extra = false;
    if (expected) {
      const j = judgeMove(expected, l);
      if (j.kind === "wrong-op") {
        steps.push({ kind: "op", verdict: "wrong-op", extra: false, undo: j.undo, wrongOp: j.why, aimed: j.aimed });
        // The next equation line carries the student's own move: judged as follow-through, not a new mistake.
        expected = null;
        wrongMoveBefore = true;
        continue;
      }
      extra = j.kind === "extra";
      expected = apply(expected, l);
    }
    rowsBack.push({ at: i, e: l });
    steps.push({ kind: "op", verdict: "ok", extra });
  }

  // Check lines after the answer don't count as the last line of the solving.
  let last = lines.length - 1;
  while (last > 0 && steps[last]?.kind === "eq" && (steps[last] as { check?: boolean }).check) last--;
  const lastStep = steps[last];
  let state: StepState;
  if (steps.some((s) => s.kind === "unclear")) state = "unclear";
  else if (firstMistake !== null) state = "mistake";
  else if (steps.some((s) => s.kind === "op" && s.verdict !== "ok")) state = "op-problem";
  else if (steps.some((s) => s.kind === "eq" && s.gap)) state = "gaps";
  else if (!lastStep || lastStep.kind !== "eq") state = "unfinished";
  else if (lastStep.conclusion || finishedText(collapseChain(lines[last]!) ?? lines[last]!)) state = "solved";
  else state = isSolvedForm(eqs[last]!) || isSolvedForm({ lhs: eqs[last]!.rhs, rhs: eqs[last]!.lhs }) ? "simplify" : "unfinished";

  const wrongRow = steps.findIndex((s) => s.kind === "op" && s.verdict === "wrong-op");
  const firstWrong = [firstMistake, wrongRow >= 0 ? wrongRow + 1 : null].filter((n): n is number => n !== null).reduce<number | null>((a, n) => (a === null ? n : Math.min(a, n)), null);
  const said = lastStep?.kind === "eq" ? lastStep.conclusion : undefined;
  const finished = lastStep?.kind === "eq" && !lastStep.check && (!!said || finishedText(collapseChain(lines[last]!) ?? lines[last]!));
  const lastRead = [...eqs].reverse().find((e): e is Equation => e !== null);
  const finalAnswer: Solution | null = said ? { kind: said } : lastRead ? solveEquation(lastRead) : null;
  // G-NONE: stopped on a numbers-only line (3 = 5, 6 = 6): what's missing is the answer in words, not x = number.
  const lastEqRead = lastStep?.kind === "eq" && !said ? eqs[last] : null;
  const needs: "x" | "words" = lastEqRead && lastEqRead.lhs.a.isZero() && lastEqRead.rhs.a.isZero() ? "words" : "x";
  const correct = firstWrong === null && state !== "unclear" && finished && finalAnswer !== null && sameSolution(finalAnswer, problemSol);
  return { steps, firstMistake, state, tip: state === "solved" ? tipFor(problemEq, lines, steps, rows, eqs) : null, firstWrong, finished, problemSolution: problemSol, finalAnswer, correct, needs };
}

/** G-TIP: one note, the first rule that applies. */
// @spec G-TIP
function tipFor(problem: Equation, lines: readonly string[], steps: StepGrade[], rows: (OpRow | null)[], eqs: (Equation | null)[]): StepTip | null {
  for (let i = 1; i + 1 < lines.length; i++) {
    const row = rows[i - 1], e = eqs[i], n = eqs[i + 1];
    if (!row?.left || !e || !n || !(linEq(e.lhs, n.lhs) && linEq(e.rhs, n.rhs))) continue;
    const terms = collectable(lines[i]!, lines[i + 1]!);
    if (terms) return { kind: "collect", op: row.left.text, terms, next: lines[i + 1]! };
  }
  const extra = steps.findIndex((s) => s.kind === "op" && s.extra);
  if (extra >= 0) {
    const used = steps.filter((s) => s.kind === "op").length;
    return { kind: "extra", op: rows[extra]!.left!.text, used, needed: movesLeft(problem) };
  }
  return null;
}

/** The like terms written separately on a line that the next line collects, e.g. "4x - 8x". */
function collectable(line: string, next: string): string | null {
  const a = splitTerms(line), b = splitTerms(next);
  if (!a || !b) return null;
  for (const side of ["lhs", "rhs"] as const) {
    const here = a.filter((t) => t.side === side);
    if (here.length <= b.filter((t) => t.side === side).length) continue;
    for (const isX of [true, false]) {
      const same = here.filter((t) => !t.value.a.isZero() === isX);
      if (same.length >= 2) return same.map((t) => t.text).join(" ");
    }
  }
  return null;
}

/**
 * Whether a move the student typed does what `want` does ("÷3", "/ 3", "÷ 3 ÷ 3" all match "÷ 3"; "×(1/3)" too).
 * Both sides, if typed, must be the same move. Used by the tutor's "what undoes it?" step (G-UNDO).
 */
// @spec G-UNDO
export function sameMove(typed: string, want: string): boolean {
  const t = parseOpRow(typed.trim()), w = parseOpRow(want.trim());
  const te = t?.left && effectOf(t.left), we = w?.left && effectOf(w.left);
  if (!te || !we) return false;
  if (t!.right) {
    const r = effectOf(t!.right);
    if (!r || !sameEffect(te, r)) return false;
  }
  return sameEffect(te, we);
}

// ---------------------------------------------------------------- simulated students

const fmtNum = (q: Q): string => (q.sign() < 0 ? `(−${q.neg()})` : `${q}`);
const fmtTerm = (v: Lin): string | null => {
  if (!v.a.isZero() && !v.b.isZero()) return null;
  const c = v.a.isZero() ? v.b : v.a;
  const mag = c.sign() < 0 ? c.neg() : c;
  const body = v.a.isZero() ? `${mag}` : mag.eq(Q.ONE) ? "x" : mag.isInt() ? `${mag}x` : `(${mag})x`;
  return `${c.sign() < 0 ? "−" : "+"}${body}`;
};

/**
 * The both-sides row a correct single move from `prev` to `next` would need, as a student would write it
 * ("−8x −8x", "÷ (−4) ÷ (−4)"), or null when none is needed (collecting, swapping) or no single move fits.
 * Used to give simulated students full Grade 8 working.
 */
// @spec G-OPS
export function inferOpRow(prev: Equation, next: Equation): string | null {
  if (sameUpToSwap(prev, next)) return null;
  const m = moveBetween(prev, next, false);
  if (!m) return null;
  if ("add" in m) {
    const t = fmtTerm(m.add);
    return t ? `${t} ${t}` : null;
  }
  const k = m.scale, inv = Q.ONE.div(k);
  const t = k.isInt() ? `× ${fmtNum(k)}` : inv.isInt() ? `÷ ${fmtNum(inv)}` : `× ${fmtNum(k)}`;
  return `${t} ${t}`;
}

/**
 * Like `inferOpRow`, but a line that moved an x-term and a number at once gets two rows (x-term first), as a
 * Grade 8 student would write them. Null when no move or pair of moves fits.
 */
// @spec G-OPS
export function inferOpRows(prev: Equation, next: Equation): string[] | null {
  if (sameUpToSwap(prev, next)) return [];
  const one = inferOpRow(prev, next);
  if (one) return [one];
  for (const [n1, n2] of [[next.lhs, next.rhs], [next.rhs, next.lhs]] as const) {
    const dl = lin(n1.a.sub(prev.lhs.a), n1.b.sub(prev.lhs.b));
    const dr = lin(n2.a.sub(prev.rhs.a), n2.b.sub(prev.rhs.b));
    if (!linEq(dl, dr)) continue;
    const x = fmtTerm(lin(dl.a, 0)), c = fmtTerm(lin(0, dl.b));
    if (x && c) return [`${x} ${x}`, `${c} ${c}`];
  }
  return null;
}

const renderSide = (v: Lin): string => {
  const parts: string[] = [];
  if (!v.a.isZero()) parts.push(showTerm(lin(v.a, 0)));
  if (!v.b.isZero()) parts.push(showTerm(lin(0, v.b)));
  if (!parts.length) return "0";
  return parts.map((t, i) => (i === 0 ? (t.startsWith("+") ? t.slice(1) : t) : ` ${t[0]} ${t.slice(1)}`)).join("").replace(/−/g, "-");
};

/**
 * What line n (1-based) should say: the equation above it with the both-sides rows since then applied, written
 * collected ("-4x = -8"). Null when no row sits between them or a row is not a clean move. The tutor judges the
 * crossed line against this, so the wrong term is the one that breaks the student's own written move.
 */
// @spec G-MOVE
export function expectedBefore(problem: string, lines: readonly string[], n: number): string | null {
  let letter: string;
  try {
    letter = letterOf(problem);
  } catch {
    return null;
  }
  const back = (t: string) => swapLetter(t, letter);
  const line = expectedInX(back(problem), lines.map(back), n);
  return line && back(line);
}

function expectedInX(problem: string, lines: readonly string[], n: number): string | null {
  let cur: Equation;
  try {
    cur = parseEquation(problem);
  } catch {
    return null;
  }
  let rowsSince = 0;
  for (const text of lines.slice(0, n - 1)) {
    if (isEqLine(text)) {
      try {
        cur = parseEquation(text);
      } catch {
        return null;
      }
      rowsSince = 0;
      continue;
    }
    const row = parseOpRow(text);
    const l = row?.left && effectOf(row.left), r = row?.right && effectOf(row.right);
    if (!l || !r || !sameEffect(l, r)) return null;
    cur = apply(cur, l);
    rowsSince++;
  }
  return rowsSince ? `${renderSide(cur.lhs)} = ${renderSide(cur.rhs)}` : null;
}
