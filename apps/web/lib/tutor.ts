import { type Lin, Q, type TermSpan, type WrongOp, checkSolution, conclusionOf, expectedBefore, lin, parseEquation, parseExpr, sameMove, solveText, splitTerms, wrongTerm } from "@mf/engine";
import type { Marking } from "./marks";
import { previousEquation, workingLines } from "./marks";
import { wordingFor } from "./tutor-wording";

/**
 * The tutor after a marked Submit (SPEC section 2 steps 3-4): the student finds the wrong term on the first
 * crossed line, then types what it should be; the right answer fixes that line and erases the lines below it.
 * A wrong-opposite row instead asks for the move that undoes its term (G-UNDO).
 * Pure: the page holds the state, this decides what the steps are.
 */
// @spec S-GUIDED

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
    }
  | {
      /** A wrong-opposite row: the student types the move that undoes the term it aimed at (G-UNDO). */
      kind: "move";
      /** 1-based number of the row. */
      line: number;
      prev: string;
      /** The row as written. */
      wrong: string;
      /** The term the row aimed at, as in a line: "3x", "x/2", "−3". */
      aimed: string;
      why: WrongOp;
      /** The move that undoes it ("÷ 3"): checked against, never shown before the student types it. */
      undo: string;
    };

/**
 * The tutor's plan for what the screen crosses first: a wrong-opposite row (G-UNDO), or else the first
 * crossed equation line.
 */
// @spec G-UNDO
export function planFor(problem: string, rawLines: readonly string[], m: Extract<Marking, { kind: "marked" }>): TutorPlan | null {
  const n = m.firstCrossed;
  const row = n !== null ? m.wrongRows?.[n - 1] : null;
  if (n !== null && row) {
    const lines = workingLines(rawLines);
    return { kind: "move", line: n, prev: previousEquation(problem, lines, n), wrong: lines[n - 1]!, ...row };
  }
  return planTutor(problem, rawLines, m.firstMistake);
}

/** The working after the right move is typed: the row rewritten, the line under it what that row gives, the rest erased. */
// @spec G-UNDO
export function applyMove(problem: string, rawLines: readonly string[], plan: Extract<TutorPlan, { kind: "move" }>): string[] {
  const lines = workingLines(rawLines).slice(0, plan.line - 1);
  const u = plan.undo.replace(/\s+/g, "");
  const row = `${u} ${u}`;
  const next = expectedBefore(problem, [...lines, row], plan.line + 1);
  return next ? [...lines, row, next] : [...lines, row];
}

/** Whether the move typed undoes the term (÷3, / 3, ÷ 3 ÷ 3 all count). */
export const moveRight = (plan: Extract<TutorPlan, { kind: "move" }>, typed: string): boolean => sameMove(typed, plan.undo);

const norm = (s: string): string => s.replace(/\s+/g, " ").trim();

/** The tutor's plan for the first crossed line, or null when nothing is crossed. */
export function planTutor(problem: string, rawLines: readonly string[], firstMistake: number | null): TutorPlan | null {
  if (firstMistake === null) return null;
  const lines = workingLines(rawLines);
  const wrong = lines[firstMistake - 1];
  if (wrong === undefined) return null;
  const prev = previousEquation(problem, lines, firstMistake); // a both-sides row above it is skipped (SPEC 2a)
  const base = { line: firstMistake, prev, wrong };
  // G-NONE rev 2: x written under a line with no x left (x = 0 under −8 = −8): the question is true or false, not
  // which number. Rewriting asks it (Tutor's ANSWER_PROMPT); a term fix would make the student type a number.
  // A wrong answer in words there (all x under 5 = 9, "-2 = -2 false") gets the same talk.
  if (numbersOnlyLine(prev) && (/x/i.test(wrong) || conclusionOf(wrong))) return { kind: "rewrite", ...base };
  // Any other line in words has no terms to tap: rewrite it (round 3: splitTerms threw on "33 = 33 true").
  if (conclusionOf(wrong)) return { kind: "rewrite", ...base };
  // With both-sides rows above, judge against what those rows give (−4x − 1 = −9, +1 +1 → −4x = −8), so the
  // wrong term is the one that breaks the student's own move; fall back to the equation above.
  const ref = expectedBefore(problem, lines, firstMistake);
  const byRef = ref ? wrongTerm(ref, wrong) : null;
  const wt = byRef ?? wrongTerm(prev, wrong);
  const judgeAgainst = byRef ? ref! : prev;
  let terms: ReturnType<typeof splitTerms>;
  try {
    terms = splitTerms(wrong);
  } catch {
    terms = null;
  }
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
  // A line with no x left can't be repaired by one term into a useful step, unless the x terms were meant to
  // cancel (no solution or every x, G-NONE): then 3 = 7 for 3 = 5 is one wrong number.
  const noX = terms.every((u) => u.value.a.isZero()) && solveText(judgeAgainst).kind === "unique";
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

// ---------------------------------------------------------------- Find it tiles

/** One tile of Find it: a term's sign or the rest of the term. */
export interface Tile {
  /** Index into the plan's `terms`. */
  term: number;
  part: "sign" | "body";
  /** As shown: "+" or "−" for a sign, "3" or "5x" for a body. */
  text: string;
}

/** Find it's tiles: every term with its sign split off as its own tile; a leading term with no sign has none. */
// @spec S-GUIDED
export function tilesOf(terms: readonly TermSpan[]): Tile[] {
  return terms.flatMap((t, i): Tile[] => {
    const m = /^\s*([+−–—-])\s*(.*)$/.exec(t.text);
    if (!m) return [{ term: i, part: "body", text: t.text }];
    return [
      { term: i, part: "sign", text: m[1] === "+" ? "+" : "−" },
      { term: i, part: "body", text: m[2]! },
    ];
  });
}

/**
 * The tile to tap: the wrong term's sign tile when only its sign is wrong (it should be the same term negated),
 * otherwise the term's own tile. A sign mistake on a leading term with no sign written has no sign tile: its body.
 */
export function rightTile(plan: Extract<TutorPlan, { kind: "term" }>, tiles: readonly Tile[]): number {
  const t = plan.terms[plan.target]!.value;
  const signOnly = plan.expected.a.eq(t.a.neg()) && plan.expected.b.eq(t.b.neg());
  const sign = tiles.findIndex((x) => x.term === plan.target && x.part === "sign");
  return signOnly && sign >= 0 ? sign : tiles.findIndex((x) => x.term === plan.target && x.part === "body");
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

/** What Fix it expects: a whole side for combine-unlike, otherwise the term. */
export const answerFor = (plan: Extract<TutorPlan, { kind: "term" }>, label: string | null): Lin =>
  plan.sideFix && (plan.sideMode || label === "combine-unlike") ? plan.sideFix.right : plan.expected;

/**
 * Whether what the student typed in Fix it is the answer, exactly (any equal form: 7, +7, + 7; 3x, +3x).
 * Unreadable input is simply not right. No choices: they could be guessed by clicking through (S-GUIDED rev 2).
 */
// @spec S-GUIDED
export function fixRight(plan: Extract<TutorPlan, { kind: "term" }>, label: string | null, typed: string): boolean {
  const t = typed.trim().replace(/^\+\s*/, "");
  if (!t) return false;
  let v: Lin;
  try {
    v = parseExpr(t);
  } catch {
    return false;
  }
  const want = answerFor(plan, label);
  return v.a.eq(want.a) && v.b.eq(want.b);
}

/** The fix the right answer applies: a whole side for combine-unlike, otherwise the term. */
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

/**
 * S-LABEL rev 1: the hint after a wrong fix takes the label known when the hint first shows, unless that label would
 * change the answer the prompt already asked for (combine-unlike asks for a whole side); then it keeps the prompt's.
 */
// @spec S-LABEL
export const hintLabel = (plan: Extract<TutorPlan, { kind: "term" }>, now: string | null, asked: string | null): string | null =>
  fixFor(plan, now) === fixFor(plan, asked) ? now : asked;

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

/** A line with no x on either side (5 = 9, −8 = −8). */
function numbersOnlyLine(line: string): boolean {
  try {
    const eq = parseEquation(line);
    return eq.lhs.a.isZero() && eq.rhs.a.isZero();
  } catch {
    return false;
  }
}

/** G-NONE rev 2: whether a numbers-only line (−8 = −8, 5 = 9) is true; null for a line with x or one that can't be read. */
export function truthOf(line: string): boolean | null {
  try {
    const eq = parseEquation(line);
    if (!eq.lhs.a.isZero() || !eq.rhs.a.isZero()) return null;
    return eq.lhs.b.eq(eq.rhs.b);
  } catch {
    return null;
  }
}

/** The student's true or false for that line ("true", "T", "no", "it's false"). */
export function truthRight(line: string, typed: string): boolean {
  const t = typed.trim().toLowerCase().replace(/[.!]/g, "").replace(/^(it'?s|it is) /, "");
  const said = /^(true|t|yes|y)$/.test(t) ? true : /^(false|f|no|n|not true)$/.test(t) ? false : null;
  return said !== null && said === truthOf(line);
}

/** Which x make it true, in words: every x for a true line, none for a false one (any wording conclusionOf reads). */
export const whichRight = (line: string, typed: string): boolean => conclusionOf(typed) === (truthOf(line) ? "all" : "none");

/** What the line becomes once the student has said it. */
export const answerLine = (line: string): string => (truthOf(line) ? "all x" : "no solution");
