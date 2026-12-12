import { type StepState, type StepTip, type WrongOp, gradeSteps, parseOpRow } from "@mf/engine";

/**
 * What the student sees beside one working line after Submit. Equation lines: correct / mistake / follow.
 * Both-sides rows (SPEC 2a): a small tick, a tick with EXTRA MOVE, or a small ✕ with its reason.
 */
export type LineMark = "correct" | "mistake" | "follow" | "op-ok" | "op-extra" | "op-one-side" | "op-mismatch" | "op-invalid" | "op-wrong-op";

export type Marking =
  /**
   * Some lines can't be read: nothing is marked; the student fixes these (1-based, blank lines removed) and submits
   * again. `noEquals` is the subset that is only missing an "=" sign, so the note can say so.
   */
  | { kind: "unreadable"; lines: number[]; noEquals: number[]; otherLetter: number[] }
  | {
      kind: "marked";
      marks: LineMark[];
      /** Per line: right, but a move on both sides has no row before it (G-MOVE). */
      gaps: boolean[];
      /** Per line: for a gap, how many moves it skipped (0 otherwise). */
      skipped: number[];
      /** First line that doesn't follow from the line before it (1-based), or null. */
      firstMistake: number | null;
      /** First line crossed on screen: that line, or a wrong-opposite row above it (G-ONE); what the classifier labels. */
      firstCrossed: number | null;
      /** For each wrong-opposite row: the term it aimed at ("3x"), why it's wrong, and the move that undoes it ("÷ 3"); else null. */
      wrongRows?: ({ aimed: string; why: WrongOp; undo: string } | null)[];
      /** Every line right, every move shown, and the last line is x = a number in simplest form. */
      solved: boolean;
      state: StepState;
      tip: StepTip | null;
      /** When not finished: the missing last line is x = a number, or the answer in words (G-NONE). */
      needs: "x" | "words";
    };

/** Blank lines are not working lines. */
export const workingLines = (lines: readonly string[]): string[] => lines.map((l) => l.trim()).filter((l) => l.length > 0);

/** A both-sides row (no "=", one or two operation parts). */
export const isOpLine = (line: string): boolean => parseOpRow(line) !== null;

/** The equation a line follows from: the nearest equation line above it (rows skipped), or the problem. */
export function previousEquation(problem: string, rawLines: readonly string[], n: number): string {
  const lines = workingLines(rawLines);
  for (let i = n - 2; i >= 0; i--) if (lines[i]!.includes("=")) return lines[i]!;
  return problem;
}


/**
 * Turns the step grader's verdicts into the marks of SPEC sections 2 and 2a:
 * a line that doesn't follow from the equation before it is a mistake (the first one, any later one, and a right
 * value reached by a wrong step); a valid step from the student's own wrong line is follow-through; both-sides
 * rows are marked on their own.
 */
// @spec S-COLOURS
export function markWorking(problem: string, rawLines: readonly string[]): Marking {
  const lines = workingLines(rawLines);
  const g = gradeSteps(problem, lines);
  const unreadable = g.steps.flatMap((s, i) => (s.kind === "unclear" ? [i + 1] : []));
  if (unreadable.length)
    return {
      kind: "unreadable",
      lines: unreadable,
      noEquals: unreadable.filter((n) => !lines[n - 1]!.includes("=") && !/^[+\-−–—×·*÷/]/.test(lines[n - 1]!)),
      otherLetter: unreadable.filter((n) => /[a-wyz]/i.test(lines[n - 1]!)),
    };
  const marks = g.steps.map((s): LineMark => {
    if (s.kind === "op") return s.verdict === "ok" ? (s.extra ? "op-extra" : "op-ok") : (`op-${s.verdict}` as LineMark);
    if (s.kind === "eq") return s.verdict === "wrong" ? "mistake" : s.followThrough ? "follow" : "correct";
    return "mistake"; // unreachable: unclear lines return above
  });
  const gaps = g.steps.map((s) => s.kind === "eq" && s.gap);
  const skipped = g.steps.map((s) => (s.kind === "eq" ? s.skipped : 0));
  const wrongRows = g.steps.map((s) => (s.kind === "op" && s.undo && s.wrongOp && s.aimed ? { aimed: s.aimed, why: s.wrongOp, undo: s.undo } : null));
  return { kind: "marked", marks, gaps, skipped, wrongRows, firstMistake: g.firstMistake, firstCrossed: g.firstWrong, solved: g.state === "solved", state: g.state, tip: g.tip, needs: g.needs };
}
