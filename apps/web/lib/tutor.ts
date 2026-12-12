import { type Lin, Q, type TermSpan, checkSolution, expectedBefore, lin, parseEquation, splitTerms, wrongTerm } from "@mf/engine";
import { previousEquation, workingLines } from "./marks";
import { wordingFor } from "./tutor-wording";

/**
 * The tutor after a marked Submit (SPEC section 2 steps 3-4): the student finds the wrong term on the first
 * crossed line, then picks what it should be; the right pick fixes that line and erases the lines below it.
 * Pure: the page holds the state, this decides what the steps are.
 */
// @spec S-GUIDED

/** One choice in Fix it. `fixed` is the line it would make; only the right choice is applied. */
export interface Choice {
  text: string;
  right: boolean;
}

/** Where the replacement sits in the fixed line (to fade it in), and what it replaces in the wrong line (to fade out). */
export interface Fixed {
  line: string;
  start: number;
  end: number;
  from: { start: number; end: number };
}

export type TutorPlan =
  | {
      kind: "term";
      /** 1-based number of the first crossed line. */
      line: number;
      prev: string;
      wrong: string;
      /** The crossed line's terms, in reading order (the tiles of Find it). */
      terms: TermSpan[];
      /** Index into `terms` of the term to find. */
      target: number;
      /** Find it is skipped when the line is "x = c": there is only one term to tap. */
      skipFind: boolean;
      /** The term-level fix (E-TERM). */
      fixed: Fixed;
      expected: Lin;
      /**
       * combine-unlike: the term-level fix (7x -> 5x) is true but teaches the wrong idea, so Fix it offers whole
       * sides instead. Present only when the side as it was in the line above makes the line follow.
       */
      sideFix: { fixed: Fixed; right: Lin; wrongSide: string } | null;
      /**
       * Set when the one-term fix would teach something wrong but restoring the whole side works (the joined-term
       * pattern of combine-unlike). Then Fix it offers sides whatever the classifier says, or before it answers.
       */
      sideMode: boolean;
    }
  | {
      /** No single term can be blamed: the student rewrites the line (SPEC 2.3). */
      kind: "rewrite";
      line: number;
      prev: string;
      wrong: string;
    };

const norm = (s: string): string => s.replace(/\s+/g, " ").trim();

/** The tutor's plan for the first crossed line, or null when nothing is crossed. */
export function planTutor(problem: string, rawLines: readonly string[], firstMistake: number | null): TutorPlan | null {
  if (firstMistake === null) return null;
  const lines = workingLines(rawLines);
  const wrong = lines[firstMistake - 1];
  if (wrong === undefined) return null;
  const prev = previousEquation(problem, lines, firstMistake); // a both-sides row above it is skipped (SPEC 2a)
  const base = { line: firstMistake, prev, wrong };
  // With both-sides rows above, judge against what those rows give (−4x − 1 = −9, +1 +1 → −4x = −8), so the
  // wrong term is the one that breaks the student's own move; fall back to the equation above.
  const ref = expectedBefore(problem, lines, firstMistake);
  const byRef = ref ? wrongTerm(ref, wrong) : null;
  const wt = byRef ?? wrongTerm(prev, wrong);
  const judgeAgainst = byRef ? ref! : prev;
  const terms = splitTerms(wrong);
  if (!wt || !terms) return { kind: "rewrite", ...base };
  const target = terms.findIndex((t) => t.start === wt.term.start);
  if (target < 0) return { kind: "rewrite", ...base };

  // Rebuild E-TERM's corrected line with markers, to know where the replacement lands.
  const t = wt.term;
  const rep = norm(wt.corrected).length === 0 ? "" : replacementText(wrong, t, wt.corrected);
  const marked = norm(`${wrong.slice(0, t.start)}\u0001${rep}\u0002${wrong.slice(t.end)}`);
  const start = marked.indexOf("\u0001");
  const line = marked.replace("\u0001", "").replace("\u0002", "");
  const end = marked.indexOf("\u0002") - 1;
  const from = { start: t.start, end: t.end };
  const fixed: Fixed = line === wt.corrected ? { line, start, end, from } : { line: wt.corrected, start: 0, end: 0, from };

  const skipFind = terms.length === 2 && terms.some((u) => u.value.b.isZero() && u.value.a.eq(Q.ONE));
  const sideFix = sideFixFor(problem, lines, firstMistake, prev, wrong, t);
  // A line with no x left can't be repaired by one term into a useful step.
  const noX = terms.every((u) => u.value.a.isZero());
  if (noX || !explainable(judgeAgainst, terms, t, wt.expected)) {
    if (sideFix && !noX) return { kind: "term", ...base, terms, target, skipFind: false, fixed, expected: wt.expected, sideFix, sideMode: true };
    return { kind: "rewrite", ...base };
  }
  return { kind: "term", ...base, terms, target, skipFind, fixed, expected: wt.expected, sideFix, sideMode: false };
}

/** A term's value as seen from the left side of "=". */
const sided = (v: Lin, side: "lhs" | "rhs"): Lin => (side === "lhs" ? v : lin(v.a.neg(), v.b.neg()));

/**
 * Whether the one-term fix is a step a teacher would show: the fixed term must be made from terms of the line
 * above (kept, moved across "=", or summed), all scaled by one common factor (dividing out, clearing fractions).
 * When the student's whole step is wrong (5x + 2 = 3x + 10 → 8x = 12), E-TERM still blames one term and the
 * "fix" (8x = 32) is no step at all: then the student rewrites the line instead.
 */
export function explainable(prev: string, terms: readonly TermSpan[], t: TermSpan, expected: Lin): boolean {
  const prevTerms = splitTerms(prev);
  if (!prevTerms) return false;
  const v = sided(expected, t.side);
  if (v.a.isZero() && v.b.isZero()) return true; // the term just goes
  const kindX = !v.a.isZero();
  const val = (l: Lin): Q => (kindX ? l.a : l.b);
  const parts: Q[] = prevTerms.map((p) => val(sided(p.value, p.side))).filter((q) => !q.isZero());
  // Scale factors: 1, and every ratio between another term of this line and a same-kind part of the line above
  // (x-terms with x-terms, numbers with numbers), as E-TERM does.
  const factors: Q[] = [Q.ONE];
  const prevSided = prevTerms.map((p) => sided(p.value, p.side));
  for (const u of terms) {
    if (u === t) continue;
    const w = sided(u.value, u.side);
    for (const p of prevSided) {
      if (!w.a.isZero() && !p.a.isZero()) factors.push(w.a.div(p.a));
      if (!w.b.isZero() && !p.b.isZero()) factors.push(w.b.div(p.b));
    }
  }
  const target = val(v);
  const n = Math.min(parts.length, 10);
  for (let mask = 1; mask < 1 << n; mask++) {
    let sum = Q.ZERO;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) sum = sum.add(parts[i]!);
    if (sum.isZero()) continue;
    for (const f of factors) if (sum.mul(f).eq(target)) return true;
  }
  return false;
}

function sideFixFor(problem: string, lines: string[], n: number, prev: string, wrong: string, t: TermSpan): Extract<TutorPlan, { kind: "term" }>["sideFix"] {
  if (t.value.a.isZero()) return null; // only a joined x-term
  let right: Lin;
  try {
    const e = parseEquation(prev);
    right = t.side === "lhs" ? e.lhs : e.rhs;
  } catch {
    return null;
  }
  if (right.a.isZero() || right.b.isZero()) return null; // the side above must have had both kinds
  const eqAt = wrong.indexOf("=");
  const wrongSide = norm(t.side === "lhs" ? wrong.slice(0, eqAt) : wrong.slice(eqAt + 1));
  const other = norm(t.side === "lhs" ? wrong.slice(eqAt + 1) : wrong.slice(0, eqAt));
  const side = sideText(right).replace(/−/g, "-");
  const line = t.side === "lhs" ? `${side} = ${other}` : `${other} = ${side}`;
  if (!fixFollows(problem, [...lines.slice(0, n - 1), line])) return null;
  const start = t.side === "lhs" ? 0 : line.length - side.length;
  const lead = (x: string) => x.length - x.trimStart().length;
  const from =
    t.side === "lhs"
      ? { start: lead(wrong), end: wrong.slice(0, eqAt).trimEnd().length }
      : { start: eqAt + 1 + lead(wrong.slice(eqAt + 1)), end: wrong.trimEnd().length };
  return { fixed: { line, start, end: start + side.length, from }, right, wrongSide };
}

/** The text E-TERM put in place of the wrong term (everything the corrected line has that the wrong line lacks). */
function replacementText(wrong: string, t: TermSpan, corrected: string): string {
  const pre = norm(wrong.slice(0, t.start));
  const post = norm(wrong.slice(t.end));
  let mid = corrected;
  if (pre && mid.startsWith(pre)) mid = mid.slice(pre.length);
  if (post && mid.endsWith(post)) mid = mid.slice(0, mid.length - post.length);
  return mid.trim();
}

// ---------------------------------------------------------------- Fix it choices

/** A term with its sign always shown, true minus: "+ 7", "− 3x", "+ 4/3". */
export function signed(v: Lin): string {
  const c = v.a.isZero() ? v.b : v.a;
  const mag = c.sign() < 0 ? c.neg() : c;
  const body = v.a.isZero() ? mag.toString() : mag.eq(Q.ONE) ? "x" : mag.isInt() ? `${mag}x` : `(${mag})x`;
  return `${c.sign() < 0 ? "−" : "+"} ${body}`;
}

/** A whole side, e.g. "4x + 3" or "−x − 2". */
export function sideText(v: Lin): string {
  const parts: string[] = [];
  if (!v.a.isZero()) parts.push(signed(lin(v.a, 0)));
  if (!v.b.isZero() || parts.length === 0) parts.push(signed(lin(0, v.b)));
  const s = parts.join(" ");
  return s.startsWith("+ ") ? s.slice(2) : s.replace(/^− /, "−");
}

const coef = (v: Lin): Q => (v.a.isZero() ? v.b : v.a);
const sameKind = (v: Lin, c: Q): Lin => (v.a.isZero() ? lin(0, c) : lin(c, 0));
const otherKind = (v: Lin, c: Q): Lin => (v.a.isZero() ? lin(c, 0) : lin(0, c));

/** Distractors per misconception, from the right term c and the student's term s (teacher pass, 10 Dec 2026). */
function distractors(label: string | null, c: Lin, s: Lin, prev: string): Lin[] {
  const cq = coef(c);
  const sq = coef(s);
  const k = (p: Q, q: Q): Q | null => (q.isZero() ? null : p.div(q));
  const out: (Lin | null)[] = [];
  switch (label) {
    case "transpose-sign":
    case "minus-bracket":
      out.push(otherKind(c, cq), otherKind(c, sq));
      break;
    case "distribute-first": {
      const m = k(cq, sq);
      out.push(m ? sameKind(c, sq.add(m)) : null, otherKind(c, cq));
      break;
    }
    case "divide-some-terms": {
      const m = k(sq, cq);
      out.push(m ? sameKind(c, sq.mul(m)) : null, m ? sameKind(c, sq.sub(m)) : null);
      break;
    }
    case "fraction-one-term": {
      const m = k(cq, sq);
      out.push(m ? sameKind(c, sq.add(m)) : null, m ? sameKind(c, sq.div(m)) : null);
      break;
    }
    case "neg-coef-sign": {
      try {
        const e = parseEquation(prev);
        const a = e.lhs.a.sub(e.rhs.a);
        const mag = a.sign() < 0 ? a.neg() : a;
        out.push(sameKind(c, cq.mul(mag)));
      } catch {
        /* fall through to the generic pool */
      }
      break;
    }
    case "miscopied":
    case "arithmetic-slip":
      out.push(sameKind(c, cq.add(Q.ONE)), sameKind(c, cq.sub(Q.ONE)));
      break;
  }
  // Generic pool, also the top-up when a rule's distractor is unusable.
  out.push(sameKind(c, cq.neg()), sameKind(c, cq.add(cq.sub(sq))), otherKind(c, cq), sameKind(c, cq.add(Q.ONE)), sameKind(c, cq.sub(Q.ONE)));
  return out.filter((d): d is Lin => d !== null);
}

/** Small stable hash, so a line always shuffles its choices the same way. */
const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

function shuffle<T>(xs: T[], seed: string): T[] {
  let h = hash(seed);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Four distinct choices: the right term, the student's own term, two distractors. Shuffled, signs always shown. */
export function choicesFor(plan: Extract<TutorPlan, { kind: "term" }>, label: string | null): Choice[] {
  if (plan.sideFix && (plan.sideMode || label === "combine-unlike")) return sideChoices(plan, plan.sideFix);
  const c = plan.expected;
  const s = plan.terms[plan.target]!.value;
  const solved = plan.skipFind;
  const show = (v: Lin): string => (solved ? sideText(v) : signed(v));
  const seen = new Set<string>();
  const out: Choice[] = [];
  const add = (v: Lin, right: boolean) => {
    const text = show(v);
    // a value of x is a number: no x-terms among the choices of "What should x equal?"
    if (seen.has(text) || (!right && (coef(v).isZero() || (solved && !v.a.isZero())))) return;
    seen.add(text);
    out.push({ text, right });
  };
  add(c, true);
  add(s, false);
  for (const d of distractors(label, c, s, plan.prev)) if (out.length < 4) add(d, false);
  return shuffle(out, plan.wrong);
}

/** combine-unlike: whole sides. The side as it was, the joined term, the product, the plain-number sum. */
function sideChoices(plan: TutorPlan, f: NonNullable<Extract<TutorPlan, { kind: "term" }>["sideFix"]>): Choice[] {
  const a = f.right.a;
  const b = f.right.b;
  const cands: [string, boolean][] = [
    [sideText(f.right), true],
    [f.wrongSide.replace(/-/g, "−"), false],
    [sideText(lin(a.mul(b), 0)), false],
    [sideText(lin(0, a.add(b))), false],
    [sideText(lin(a.add(b), 0)), false],
  ];
  const seen = new Set<string>();
  const out: Choice[] = [];
  for (const [text, right] of cands) if (!seen.has(text) && out.length < 4) { seen.add(text); out.push({ text, right }); }
  return shuffle(out, plan.wrong);
}

/** The fix the right choice applies: a whole side for combine-unlike, otherwise the term. */
export const fixFor = (plan: Extract<TutorPlan, { kind: "term" }>, label: string | null): Fixed =>
  plan.sideFix && (plan.sideMode || label === "combine-unlike") ? plan.sideFix.fixed : plan.fixed;

/** Whether a label's own wording fits this line; when it doesn't, the tutor uses the generic wording. */
export function labelFits(plan: TutorPlan, label: string | null): boolean {
  if (!label || plan.kind !== "term") return false;
  const t = plan.terms[plan.target]!;
  if (label === "divide-some-terms" || label === "fraction-one-term") {
    // The rule is "this term was left as it was": it must appear unchanged, on the same side, in the line above.
    const prevTerms = splitTerms(plan.prev) ?? [];
    return prevTerms.some((p) => p.side === t.side && p.value.a.eq(t.value.a) && p.value.b.eq(t.value.b));
  }
  if (label === "one-side-only") return false; // no single term to blame: handled as a rewrite
  if (label === "no-match") return false; // T-NOMATCH: the tool can't explain it, so the student gets the generic wording
  return true;
}

/** The label the wording and distractors use: the classifier's, if it fits this line. */
export const effectiveLabel = (plan: TutorPlan, label: string | null | undefined): string | null =>
  plan.kind === "term" && plan.sideMode ? "combine-unlike" : label && labelFits(plan, label) ? label : null;

/** The hint shown after a wrong pick, or for a rewrite. */
export const hintFor = (plan: TutorPlan, label: string | null | undefined): string =>
  wordingFor(plan.kind === "rewrite" ? (label ?? null) : effectiveLabel(plan, label)).fixHint;

// ---------------------------------------------------------------- applying the fix

/** The working after the fix: the crossed line replaced, every line below it erased (S-AUTOFIX). */
// @spec S-AUTOFIX
export function applyFix(rawLines: readonly string[], plan: Extract<TutorPlan, { kind: "term" }>, label: string | null): string[] {
  const lines = workingLines(rawLines);
  return [...lines.slice(0, plan.line - 1), fixFor(plan, label).line];
}

/** The working handed back for a rewrite: lines below the crossed one erased, the crossed one open to edit. */
export function rewriteFrom(rawLines: readonly string[], plan: TutorPlan): string[] {
  return workingLines(rawLines).slice(0, plan.line);
}

/** True when the fixed working follows all the way down (used as a guard in tests and before applying). */
export function fixFollows(problem: string, lines: readonly string[]): boolean {
  return checkSolution(problem, [...lines]).firstWrongLine === null;
}

/** The side ("left"/"right") of the term to find, for the {side} placeholder. */
export const sideOf = (plan: TutorPlan): string =>
  plan.kind === "term" && plan.terms[plan.target]!.side === "rhs" ? "right" : "left";
