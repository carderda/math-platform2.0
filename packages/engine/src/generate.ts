import { checkSolution, describeAnswer } from "./check";
import { type Bug, type Plan, type Problem, correctAnswer, runProcedure, simulateWrong } from "./procedure";
import { type Rng, makeRng } from "./rng";
import { type Atom, type Eq, type Side, type Term, evalSide, renderEq } from "./spec";
import { ARITHMETIC_SLIP, MISCONCEPTION_IDS, TAXONOMY_VERSION } from "./taxonomy";
import { Q, gcd, lcm } from "./rational";

export type Family = "both" | "like" | "bracket" | "minusBracket" | "fraction" | "common";
export const FAMILIES: readonly Family[] = ["both", "like", "bracket", "minusBracket", "fraction", "common"];

const X = (c: number): Atom => ({ k: "x", c });
const N = (c: number): Atom => ({ k: "n", c });
const drop0 = (ts: Term[]): Term[] => ts.filter((t) => !((t.k === "x" || t.k === "n") && t.c === 0));

/** Appends the constant that makes x0 the solution: L(x0) = R(x0). */
function closeWith(L: Side, Rpart: Side, x0: number): Eq | null {
  const l = evalSide(L);
  const r = evalSide(Rpart);
  const A = l.a.sub(r.a);
  if (A.isZero()) return null;
  const d = l.a.sub(r.a).mul(Q0(x0)).add(l.b).sub(r.b);
  if (!d.isInt()) return null;
  const dn = Number(d.n);
  if (Math.abs(dn) > 60) return null;
  return { L, R: drop0([...Rpart, N(dn)]) };
}
const Q0 = (n: number): Q => Q.of(n);

/** Equation with unique integer solution x0, shaped by `family`; null if this draw is unusable. */
export function makeProblem(family: Family, rng: Rng): { problem: Problem; x0: number } | null {
  const x0 = rng.nz(-9, 9);
  const coef = (): number => rng.nz(-6, 6);
  const plan: Plan = { divideFirst: false };
  let eq: Eq | null = null;

  switch (family) {
    case "both": {
      const a = rng.int(2, 9);
      const c = rng.chance(0.5) ? rng.int(1, a - 1) : rng.int(a + 1, 10); // second case → negative x-coefficient after moving
      eq = closeWith([X(a), N(rng.nz(-12, 12))], [X(c)], x0);
      break;
    }
    case "like": {
      const a = rng.int(2, 6);
      const b = rng.int(2, 6);
      const c = rng.int(1, 5);
      const k = rng.nz(-9, 9);
      eq = closeWith(rng.chance(0.5) ? [X(a), N(k), X(b)] : [N(k), X(a), X(b)], [X(c)], x0);
      break;
    }
    case "bracket": {
      const m = rng.int(2, 5);
      const inner: Atom[] = [X(rng.chance(0.3) ? rng.int(2, 3) : 1), N(rng.nz(-8, 8))];
      const L: Term[] = [{ k: "br", m, inner }];
      if (rng.chance(0.4)) L.push(N(rng.nz(-8, 8)));
      eq = closeWith(L, rng.chance(0.85) ? [X(rng.nz(-3, 8))] : [], x0);
      break;
    }
    case "minusBracket": {
      const lead = rng.nz(-12, 12);
      const inner: Atom[] = [X(rng.int(1, 3)), N(rng.nz(-8, 8))];
      const lhs: Term[] = rng.chance(0.75) ? [N(lead), { k: "br", m: -1, inner }] : [X(rng.int(2, 6)), { k: "br", m: -1, inner }];
      eq = closeWith(lhs, rng.chance(0.4) ? [X(rng.nz(-4, 6))] : [], x0);
      break;
    }
    case "fraction": {
      const d1 = rng.pick([2, 3, 4, 5]);
      const two = rng.chance(0.4);
      const d2 = two ? rng.pick([2, 3, 4, 6].filter((d) => d !== d1)) : 1;
      const L = lcm(d1, d2);
      const k = rng.nz(-4, 4);
      const x1 = x0 * L;
      if (Math.abs(x1) > 40) return null;
      const c1 = rng.chance(0.3) ? rng.int(2, 3) : 1;
      const left: Term[] = rng.chance(0.5) ? [{ k: "fx", c: c1, d: d1 }, N(k)] : [N(k), { k: "fx", c: c1, d: d1 }];
      const c2 = rng.pick([1, 1, 2]);
      if (gcd(c1, d1) !== 1 || (two && gcd(c2, d2) !== 1)) return null; // keep fractions in lowest terms
      const right: Term[] = two ? [{ k: "fx", c: c2, d: d2 }] : [];
      const e = closeWith(left, right, x1);
      if (!e) return null;
      return { problem: { eq: e, plan }, x0: x1 };
    }
    case "common": {
      const a = rng.int(2, 6);
      const c = rng.chance(0.5) ? rng.int(1, a - 1) : rng.int(a + 1, 7);
      const base = closeWith([X(a), N(rng.nz(-6, 6))], [X(c)], x0);
      if (!base) return null;
      const g = rng.int(2, 4);
      const mul = (s: Side): Term[] => s.map((t) => (t.k === "x" || t.k === "n" ? { k: t.k, c: t.c * g } : t));
      const e = { L: mul(base.L), R: mul(base.R) };
      return { problem: { eq: e, plan: { divideFirst: true } }, x0 };
    }
  }
  if (!eq) return null;
  return { problem: { eq, plan }, x0 };
}

export interface GenItem {
  id: string;
  split: "synthetic";
  problem: string;
  steps: string[];
  correct_answer: string;
  student_answer: string;
  label: string;
  first_wrong_line: number | null;
  errors: { label: string; line: number }[];
  family: Family;
  seed: number;
}

export interface GenResult {
  taxonomy_version: string;
  items: GenItem[];
  stats: { attempts: number; discarded: Record<string, number> };
}

export interface GenOptions {
  seed: number;
  perLabel: number;
  labels?: readonly Bug[];
  /** Cap on attempts per label before giving up (default perLabel * 400). */
  maxAttemptsPerLabel?: number;
}

/** equals-chain is not simulated: the checker labels a chained line itself (T-SIM, T-CHAIN). */
export const SIMULATED_BUGS: readonly Bug[] = [...MISCONCEPTION_IDS.filter((id) => id !== "equals-chain"), ARITHMETIC_SLIP];
const ALL_BUGS = SIMULATED_BUGS;

/** Re-verifies a run independently with the checker; returns the item or a discard reason. */
function verify(
  problem: Problem,
  lines: string[],
  bug: Bug | null,
  bugLine: number | null,
): { ok: true; correctAns: string; studentAns: string } | { ok: false; why: string } {
  if (lines.length < 3 || lines.length > 5) return { ok: false, why: "length" };
  const text = renderEq(problem.eq);
  const r = checkSolution(text, lines);
  if (!r.solved) return { ok: false, why: "unsolved" };
  if (r.firstUnclearLine !== null) return { ok: false, why: "unclear" };
  if (!r.problemSolution || r.problemSolution.kind !== "unique") return { ok: false, why: "no-unique-solution" };
  if (bug === null) return r.correct ? { ok: true, correctAns: describeAnswer(r), studentAns: describeAnswer(r) } : { ok: false, why: "correct-run-not-correct" };
  if (r.correct) return { ok: false, why: "bug-gives-right-answer" };
  if (r.firstWrongLine !== bugLine) return { ok: false, why: "first-wrong-line-mismatch" };
  const c = correctAnswer(problem);
  return { ok: true, correctAns: c ? c.toString() : "?", studentAns: describeAnswer(r) };
}

/** Seeded, de-duplicated, fully verified labeled wrong solutions (target `perLabel` per label). */
export function generateWrongSolutions(opts: GenOptions): GenResult {
  const labels = opts.labels ?? ALL_BUGS;
  const items: GenItem[] = [];
  const discarded: Record<string, number> = {};
  let attempts = 0;
  const seen = new Set<string>();
  const bump = (k: string): void => {
    discarded[k] = (discarded[k] ?? 0) + 1;
  };

  for (const bug of labels) {
    let got = 0;
    let n = 0;
    const max = opts.maxAttemptsPerLabel ?? opts.perLabel * 400;
    while (got < opts.perLabel && n < max) {
      n++;
      attempts++;
      const seed = (opts.seed * 1_000_003 + labels.indexOf(bug) * 7_919 + n) >>> 0;
      const rng = makeRng(seed);
      const family = rng.pick(FAMILIES);
      const made = makeProblem(family, rng);
      if (!made) {
        bump("problem");
        continue;
      }
      const run = simulateWrong(made.problem, bug, rng);
      if (!run || run.bugLine === null) {
        bump("bug-not-applicable");
        continue;
      }
      const v = verify(made.problem, run.lines, bug, run.bugLine);
      if (!v.ok) {
        bump(v.why);
        continue;
      }
      const problemText = renderEq(made.problem.eq);
      const key = `${problemText}|${bug}|${run.lines.join("/")}`;
      if (seen.has(key)) {
        bump("duplicate");
        continue;
      }
      seen.add(key);
      got++;
      items.push({
        id: `g-${bug}-${String(got).padStart(3, "0")}`,
        split: "synthetic",
        problem: problemText,
        steps: run.lines,
        correct_answer: v.correctAns,
        student_answer: v.studentAns,
        label: bug,
        first_wrong_line: run.bugLine,
        errors: [{ label: bug, line: run.bugLine }],
        family,
        seed,
      });
    }
  }
  return { taxonomy_version: TAXONOMY_VERSION, items, stats: { attempts, discarded } };
}

/** Seeded fully-correct worked solutions (3–5 lines), for false-alarm testing. */
export function generateCorrect(opts: { seed: number; count: number }): GenItem[] {
  const out: GenItem[] = [];
  const seen = new Set<string>();
  for (let n = 0; out.length < opts.count && n < opts.count * 400; n++) {
    const seed = (opts.seed * 1_000_003 + 31 * 7_919 + n) >>> 0;
    const rng = makeRng(seed);
    const family = rng.pick(FAMILIES);
    const made = makeProblem(family, rng);
    if (!made) continue;
    const run = runProcedure(made.problem);
    if (!run) continue;
    const v = verify(made.problem, run.lines, null, null);
    if (!v.ok) continue;
    const problemText = renderEq(made.problem.eq);
    if (seen.has(problemText)) continue;
    seen.add(problemText);
    out.push({
      id: `g-correct-${String(out.length + 1).padStart(3, "0")}`,
      split: "synthetic",
      problem: problemText,
      steps: run.lines,
      correct_answer: v.correctAns,
      student_answer: v.studentAns,
      label: "correct",
      first_wrong_line: null,
      errors: [],
      family,
      seed,
    });
  }
  return out;
}

/**
 * G-MIX / G-NONE (8.EE.C.7a): an equation whose x terms cancel, with no solution or every x as its answer.
 * Shaped like the one-answer families (a bracket to expand, like terms to collect, a minus bracket) so the
 * student can't tell from the look of it.
 */
// @spec G-MIX
export function makeSpecialProblem(kind: "none" | "all", rng: Rng): string {
  for (let tries = 0; tries < 50; tries++) {
    const shape = rng.pick(["bracket", "like", "minusBracket"] as const);
    let L: Term[], xs: number, k: number;
    if (shape === "bracket") {
      const m = rng.int(2, 6), p = rng.nz(-8, 8);
      L = [{ k: "br", m, inner: [X(1), N(p)] }];
      if (rng.chance(0.4)) {
        const extra = rng.nz(-3, 4);
        L.push(X(extra));
        xs = m + extra;
      } else xs = m;
      k = m * p;
    } else if (shape === "like") {
      const a = rng.int(2, 7), c = rng.nz(-4, 5), b = rng.nz(-12, 12);
      L = rng.chance(0.5) ? [X(a), N(b), X(c)] : [N(b), X(a), X(c)];
      xs = a + c;
      k = b;
    } else {
      const a = rng.int(2, 6), p = rng.nz(-8, 8);
      L = [X(a), { k: "br", m: -1, inner: [X(1), N(p)] }];
      xs = a - 1;
      k = -p;
    }
    if (xs === 0) continue;
    const q = kind === "all" ? k : k + rng.nz(-6, 6);
    const R: Term[] = drop0(rng.chance(0.5) ? [X(xs), N(q)] : [N(q), X(xs)]);
    const text = renderEq({ L, R });
    const sol = checkSolution(text, []).problemSolution;
    if (sol.kind === kind) return text;
  }
  return kind === "all" ? "3(x + 2) = 3x + 6" : "2(x + 1) = 2x + 5";
}
