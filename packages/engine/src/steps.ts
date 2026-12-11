import { type Lin, NonLinearError, lin, linAdd, linScale } from "./linear";
import { type Equation, ParseError, parseEquation, parseExpr } from "./parse";
import { Q } from "./rational";
import { isSolvedForm, sameSolution, solveEquation } from "./solve";
import { splitTerms } from "./term";

/**
 * The step grader (SPEC section 2a, Year 7): a working is equation lines and both-sides rows. Each move on both
 * sides needs its row; the rows are marked on their own; "right" and "finished" are separate verdicts.
 * Pure and deterministic. The equation-to-equation check is the same solution-set check as `checkSolution`.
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
      const m = /^[+\-−–—]?\s*(\d+(\.\d+)?)?\s*[xX]?/.exec(s.slice(i))!;
      operand = m[0];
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
  if (parts.length === 0 || parts.length > 2) return null;
  return parts.length === 2 ? { left: parts[0]!, right: parts[1]! } : { left: parts[0]!, right: null };
}

type Effect = { add: Lin } | { scale: Q };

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
  if (a.eq(c)) return 0; // no unique solution: nothing to count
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
    }
  | {
      kind: "op";
      verdict: "ok" | "one-side" | "mismatch" | "invalid";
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

/** Grades a working (blank lines already removed) against its problem. */
// @spec G-MOVE
export function gradeSteps(problem: string, lines: readonly string[]): StepResult {
  const problemEq = parseEquation(problem);
  const problemSol = solveEquation(problemEq);
  const steps: StepGrade[] = [];
  let prevSol = problemSol;
  /** The previous equation with the rows since it applied; null when a row since it was not a clean move. */
  let expected: Equation | null = problemEq;
  let firstMistake: number | null = null;
  const rows: (OpRow | null)[] = [];
  const eqs: (Equation | null)[] = [];

  for (const [i, text] of lines.entries()) {
    if (isEqLine(text)) {
      rows.push(null);
      let eq: Equation;
      try {
        eq = parseEquation(text);
      } catch (e) {
        if (!(e instanceof ParseError || e instanceof NonLinearError || e instanceof RangeError)) throw e;
        steps.push({ kind: "unclear", reason: (e as Error).message, noEquals: false });
        eqs.push(null);
        continue;
      }
      eqs.push(eq);
      const sol = solveEquation(eq);
      const ok = sameSolution(sol, prevSol);
      if (!ok && firstMistake === null) firstMistake = i + 1;
      const gap = ok && expected !== null && !sameUpToSwap(eq, expected);
      const skipped = gap && expected ? Math.max(1, movesLeft(expected) - movesLeft(eq)) : 0;
      steps.push({ kind: "eq", verdict: ok ? "ok" : "wrong", followThrough: ok && !sameSolution(sol, problemSol), gap, skipped });
      prevSol = sol;
      expected = eq;
      continue;
    }
    eqs.push(null);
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
      const after = apply(expected, l);
      extra = movesLeft(after) >= movesLeft(expected);
      expected = after;
    }
    steps.push({ kind: "op", verdict: "ok", extra });
  }

  const last = lines.length - 1;
  const lastStep = steps[last];
  let state: StepState;
  if (steps.some((s) => s.kind === "unclear")) state = "unclear";
  else if (firstMistake !== null) state = "mistake";
  else if (steps.some((s) => s.kind === "op" && s.verdict !== "ok")) state = "op-problem";
  else if (steps.some((s) => s.kind === "eq" && s.gap)) state = "gaps";
  else if (!lastStep || lastStep.kind !== "eq") state = "unfinished";
  else if (finishedText(lines[last]!)) state = "solved";
  else state = isSolvedForm(eqs[last]!) || isSolvedForm({ lhs: eqs[last]!.rhs, rhs: eqs[last]!.lhs }) ? "simplify" : "unfinished";

  return { steps, firstMistake, state, tip: state === "solved" ? tipFor(problemEq, lines, steps, rows, eqs) : null };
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
 * Used to give simulated students full Year 7 working.
 */
// @spec G-OPS
export function inferOpRow(prev: Equation, next: Equation): string | null {
  if (sameUpToSwap(prev, next)) return null;
  for (const [n1, n2] of [[next.lhs, next.rhs], [next.rhs, next.lhs]] as const) {
    const dl = lin(n1.a.sub(prev.lhs.a), n1.b.sub(prev.lhs.b));
    const dr = lin(n2.a.sub(prev.rhs.a), n2.b.sub(prev.rhs.b));
    if (linEq(dl, dr)) {
      const t = fmtTerm(dl);
      if (t) return `${t} ${t}`;
    }
    const ratio = (p: Lin, q: Lin): Q | null => (!q.a.isZero() ? p.a.div(q.a) : !q.b.isZero() ? p.b.div(q.b) : null);
    const k = ratio(n1, prev.lhs);
    if (k && !k.isZero() && linEq(linScale(prev.lhs, k), n1) && linEq(linScale(prev.rhs, k), n2)) {
      const inv = Q.ONE.div(k);
      const t = k.isInt() ? `× ${fmtNum(k)}` : inv.isInt() ? `÷ ${fmtNum(inv)}` : `× ${fmtNum(k)}`;
      return `${t} ${t}`;
    }
  }
  return null;
}

/**
 * Like `inferOpRow`, but a line that moved an x-term and a number at once gets two rows (x-term first), as a
 * Year 7 student would write them. Null when no move or pair of moves fits.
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
