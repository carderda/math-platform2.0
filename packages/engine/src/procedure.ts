import { Q, gcd, lcm } from "./rational";
import type { Rng } from "./rng";
import { type Atom, type Eq, type Side, type Term, atoms, evalSide, renderEq } from "./spec";
import { ARITHMETIC_SLIP, type MisconceptionId } from "./taxonomy";

/**
 * A worked-solution procedure with optional injected bugs. The correct procedure runs these stages,
 * emitting a line whenever the equation changes:
 *   divide (optional common factor) → fractions (clear) → expand (brackets) → collect → moveX → moveConst
 *   → collect → solve
 * A bug is injected at ONE stage; every later stage then runs correctly on the student's own equation
 * (follow-through), exactly as a student carrying a single misconception would.
 */
export type Bug = MisconceptionId | typeof ARITHMETIC_SLIP;
export type Stage = "divide" | "fractions" | "expand" | "collect1" | "moveX" | "moveConst" | "collect2" | "solve";
export const STAGES: readonly Stage[] = ["divide", "fractions", "expand", "collect1", "moveX", "moveConst", "collect2", "solve"];

export interface Plan {
  /** Divide a common factor out of every term first (only for "common factor" problems). */
  divideFirst: boolean;
}
export interface Problem {
  eq: Eq;
  plan: Plan;
}
export interface Injection {
  stage: Stage;
  bug: Bug;
  rng: Rng;
}
export interface Run {
  /** Student working, one equation per line (the problem itself is not included). */
  lines: string[];
  /** 1-based line the bug produced; null for a correct run. */
  bugLine: number | null;
}

const X = (c: number): Atom => ({ k: "x", c });
const N = (c: number): Atom => ({ k: "n", c });
const scaleAtom = (a: Atom, m: number): Atom => ({ k: a.k, c: a.c * m });
const withoutZero = (ts: readonly Term[]): Term[] => ts.filter((t) => !((t.k === "x" || t.k === "n") && t.c === 0));
const isAtomSide = (s: Side): boolean => s.every((t) => t.k === "x" || t.k === "n");

interface Ctx {
  plan: Plan;
  /** Set only at the stage where a bug is injected. */
  bug?: Bug;
  rng?: Rng;
}

// ---------------------------------------------------------------- divide
function commonFactor(eq: Eq): number {
  if (!isAtomSide(eq.L) || !isAtomSide(eq.R)) return 1;
  let g = 0;
  for (const a of [...atoms(eq.L), ...atoms(eq.R)]) g = gcd(g, Math.abs(a.c));
  return g;
}

function divide(eq: Eq, ctx: Ctx): Eq {
  const g = commonFactor(eq);
  if (!ctx.plan.divideFirst || g < 2) return eq;
  const total = eq.L.length + eq.R.length;
  const skip = ctx.bug === "divide-some-terms" && ctx.rng ? ctx.rng.int(0, total - 1) : -1;
  let i = 0;
  const f = (a: Atom): Atom => (i++ === skip ? a : { k: a.k, c: a.c / g });
  return { L: atoms(eq.L).map(f), R: atoms(eq.R).map(f) };
}

// ---------------------------------------------------------------- fractions
function clearFractions(eq: Eq, ctx: Ctx): Eq {
  const all = [...eq.L, ...eq.R];
  if (!all.some((t) => t.k === "fx")) return eq;
  const L = all.reduce((acc, t) => (t.k === "fx" ? lcm(acc, t.d) : acc), 1);
  const side = (s: Side): Term[] => {
    const hasFx = s.some((t) => t.k === "fx");
    // Bug: only the fractional terms are multiplied, and only on sides that contain a fraction.
    const partial = ctx.bug === "fraction-one-term" && hasFx;
    return s.map((t): Term => {
      if (t.k === "fx") return X((t.c * L) / t.d);
      if (partial) return t;
      return t.k === "br" ? { ...t, m: t.m * L } : scaleAtom(t, L);
    });
  };
  return { L: side(eq.L), R: side(eq.R) };
}

// ---------------------------------------------------------------- expand
const qualifiesDistribute = (t: Term): boolean => t.k === "br" && Math.abs(t.m) >= 2 && t.inner.length >= 2;
const qualifiesMinus = (t: Term): boolean => t.k === "br" && t.m === -1 && t.inner.length >= 2;

function expand(eq: Eq, ctx: Ctx): Eq {
  const side = (s: Side): Term[] =>
    s.flatMap((t): Term[] => {
      if (t.k !== "br") return [t];
      if (ctx.bug === "distribute-first" && qualifiesDistribute(t)) {
        return t.inner.map((a, i) => (i === 0 ? scaleAtom(a, t.m) : a));
      }
      if (ctx.bug === "minus-bracket" && qualifiesMinus(t)) {
        return t.inner.map((a, i) => (i === 0 ? scaleAtom(a, -1) : a));
      }
      return t.inner.map((a) => scaleAtom(a, t.m));
    });
  return { L: withoutZero(side(eq.L)), R: withoutZero(side(eq.R)) };
}

// ---------------------------------------------------------------- collect
const count = (s: Side, k: "x" | "n"): number => atoms(s).filter((a) => a.k === k).length;
const sum = (s: Side, k: "x" | "n"): number => atoms(s).reduce((acc, a) => (a.k === k ? acc + a.c : acc), 0);

function collect(eq: Eq, ctx: Ctx): Eq {
  if (!isAtomSide(eq.L) || !isAtomSide(eq.R)) return eq;
  const sides: ("L" | "R")[] = ["L", "R"];
  const rng = ctx.rng;
  let combineSide: "L" | "R" | null = null;
  let slip: { side: "L" | "R"; kind: "x" | "n"; delta: number } | null = null;

  if (ctx.bug === "combine-unlike" && rng) {
    const cands = sides.filter((s) => count(eq[s], "x") >= 1 && count(eq[s], "n") >= 1);
    if (cands.length) combineSide = rng.pick(cands);
  }
  if (ctx.bug === ARITHMETIC_SLIP && rng) {
    const cands = sides.flatMap((s) => (["x", "n"] as const).filter((k) => count(eq[s], k) >= 2).map((k) => ({ side: s, kind: k })));
    if (cands.length) slip = { ...rng.pick(cands), delta: rng.nz(-3, 3) };
  }

  // detached-minus: one negative term loses its minus as the line is rewritten (it is not moved across =).
  let detach: { side: "L" | "R"; kind: "x" | "n" } | null = null;
  if (ctx.bug === "detached-minus" && rng) {
    const cands = sides.flatMap((s) => (["x", "n"] as const).filter((k) => sum(eq[s], k) < 0).map((k) => ({ side: s, kind: k })));
    if (cands.length) detach = rng.pick(cands);
  }

  const build = (s: "L" | "R"): Term[] => {
    const sx = sum(eq[s], "x");
    const sn = sum(eq[s], "n");
    if (combineSide === s) return withoutZero([X(sx + sn)]);
    const dx = slip && slip.side === s && slip.kind === "x" ? slip.delta : 0;
    const dn = slip && slip.side === s && slip.kind === "n" ? slip.delta : 0;
    const fx = detach && detach.side === s && detach.kind === "x" ? -1 : 1;
    const fn = detach && detach.side === s && detach.kind === "n" ? -1 : 1;
    return withoutZero([X((sx + dx) * fx), N((sn + dn) * fn)]);
  };
  return { L: build("L"), R: build("R") };
}

// ---------------------------------------------------------------- move terms across =
function moveX(eq: Eq, ctx: Ctx): Eq {
  if (!isAtomSide(eq.R)) return eq;
  const moved = atoms(eq.R).filter((a) => a.k === "x");
  if (!moved.length) return eq;
  const keep = atoms(eq.R).filter((a) => a.k !== "x");
  const arriving = ctx.bug === "one-side-only" ? [] : moved.map((a) => (ctx.bug === "transpose-sign" ? a : scaleAtom(a, -1)));
  return { L: withoutZero([...eq.L, ...arriving]), R: keep };
}

function moveConst(eq: Eq, ctx: Ctx): Eq {
  if (!isAtomSide(eq.L)) return eq;
  const moved = atoms(eq.L).filter((a) => a.k === "n");
  if (!moved.length) return eq;
  const keep = atoms(eq.L).filter((a) => a.k !== "n");
  const arriving = ctx.bug === "one-side-only" ? [] : moved.map((a) => (ctx.bug === "transpose-sign" ? a : scaleAtom(a, -1)));
  return { L: keep, R: withoutZero([...eq.R, ...arriving]) };
}

// ---------------------------------------------------------------- solve
function solveParts(eq: Eq): { A: Q; B: Q } {
  const l = evalSide(eq.L);
  const r = evalSide(eq.R);
  return { A: l.a.sub(r.a), B: r.b.sub(l.b) };
}

function solveLine(eq: Eq, ctx: Ctx): string | null {
  const { A, B } = solveParts(eq);
  if (A.isZero()) return null;
  let v = B.div(A);
  if (ctx.bug === "neg-coef-sign" && A.sign() < 0 && !B.isZero()) v = v.neg();
  if (ctx.bug === "one-side-only" && !B.isZero() && A.n !== 1n && A.n !== -1n) v = B;
  if (ctx.bug === "wrong-inverse-op" && wholeCoef(A)) v = B.sub(A);
  if (ctx.bug === "divide-wrong-way" && wholeCoef(A) && !B.isZero()) v = A.div(B);
  return `x = ${v.toString()}`;
}

/** A whole-number coefficient other than ±1: the shape these solve-stage bugs need (3x = 12). */
const wholeCoef = (A: Q): boolean => A.d === 1n && A.n !== 1n && A.n !== -1n;

// ---------------------------------------------------------------- can a bug be injected here?
function can(stage: Stage, eq: Eq, plan: Plan, bug: Bug): boolean {
  switch (stage) {
    case "divide":
      return bug === "divide-some-terms" && plan.divideFirst && commonFactor(eq) >= 2 && eq.L.length + eq.R.length >= 2;
    case "fractions": {
      const all = [...eq.L, ...eq.R];
      return bug === "fraction-one-term" && all.some((t) => t.k === "fx") && all.some((t) => t.k !== "fx");
    }
    case "expand": {
      const all = [...eq.L, ...eq.R];
      return (bug === "distribute-first" && all.some(qualifiesDistribute)) || (bug === "minus-bracket" && all.some(qualifiesMinus));
    }
    case "collect1":
    case "collect2": {
      if (!isAtomSide(eq.L) || !isAtomSide(eq.R)) return false;
      const sides = [eq.L, eq.R];
      if (bug === "combine-unlike") return sides.some((s) => count(s, "x") >= 1 && count(s, "n") >= 1);
      if (bug === ARITHMETIC_SLIP) return sides.some((s) => count(s, "x") >= 2 || count(s, "n") >= 2);
      if (bug === "detached-minus") return sides.some((s) => sum(s, "x") < 0 || sum(s, "n") < 0);
      return false;
    }
    case "moveX":
      return (bug === "transpose-sign" || bug === "one-side-only") && isAtomSide(eq.R) && atoms(eq.R).some((a) => a.k === "x");
    case "moveConst":
      return (bug === "transpose-sign" || bug === "one-side-only") && isAtomSide(eq.L) && atoms(eq.L).some((a) => a.k === "n");
    case "solve": {
      const { A, B } = solveParts(eq);
      if (B.isZero() || A.isZero()) return false;
      return (
        (bug === "neg-coef-sign" && A.sign() < 0) ||
        (bug === "one-side-only" && A.n !== 1n && A.n !== -1n) ||
        (bug === "wrong-inverse-op" && wholeCoef(A)) ||
        (bug === "divide-wrong-way" && wholeCoef(A) && !(A.eq(B) || A.eq(B.neg())))
      );
    }
  }
}

const STAGE_FN: Record<Exclude<Stage, "solve">, (eq: Eq, ctx: Ctx) => Eq> = {
  divide,
  fractions: clearFractions,
  expand,
  collect1: collect,
  moveX,
  moveConst,
  collect2: collect,
};

/** Runs the procedure; with `inj`, the bug is injected at that stage. Null if the run degenerates. */
export function runProcedure(p: Problem, inj?: Injection): Run | null {
  let eq = p.eq;
  const lines: string[] = [];
  let last = renderEq(eq);
  let bugLine: number | null = null;
  for (const stage of STAGES) {
    const injected = inj?.stage === stage;
    const ctx: Ctx = injected ? { plan: p.plan, bug: inj.bug, rng: inj.rng } : { plan: p.plan };
    let line: string | null;
    if (stage === "solve") {
      line = solveLine(eq, ctx);
      if (line === null) return null;
    } else {
      eq = STAGE_FN[stage](eq, ctx);
      line = renderEq(eq);
    }
    if (line !== last) {
      lines.push(line);
      last = line;
      if (injected) bugLine = lines.length;
    }
  }
  if (inj && bugLine === null) return null; // the bug left no trace (produced the same line as the correct one)
  return { lines, bugLine };
}

/** Stages where `bug` can be injected into this problem (probed on the correct run). */
export function applicableStages(p: Problem, bug: Bug): Stage[] {
  const out: Stage[] = [];
  let eq = p.eq;
  for (const stage of STAGES) {
    if (can(stage, eq, p.plan, bug)) out.push(stage);
    if (stage !== "solve") eq = STAGE_FN[stage](eq, { plan: p.plan });
  }
  return out;
}

/** A solution carrying `bug` at a random applicable stage, or null if the bug cannot occur in this problem. */
export function simulateWrong(p: Problem, bug: Bug, rng: Rng): Run | null {
  const stages = applicableStages(p, bug);
  if (!stages.length) return null;
  return runProcedure(p, { stage: rng.pick(stages), bug, rng });
}

export const correctAnswer = (p: Problem): Q | null => {
  const { A, B } = solveParts(p.eq);
  return A.isZero() ? null : B.div(A);
};
