import { checkSolution } from "@mf/engine";

/** What the student sees beside one working line after Submit. */
export type LineMark = "correct" | "mistake" | "follow";

export type Marking =
  /**
   * Some lines can't be read: nothing is marked; the student fixes these (1-based, blank lines removed) and submits
   * again. `noEquals` is the subset that is only missing an "=" sign, so the note can say so.
   */
  | { kind: "unreadable"; lines: number[]; noEquals: number[]; otherLetter: number[] }
  | {
      kind: "marked";
      marks: LineMark[];
      /** First line that doesn't follow from the line before it (1-based), or null. */
      firstMistake: number | null;
      /** Every line correct, the last line is x = c and it is the problem's answer. */
      solved: boolean;
    };

/** Blank lines are not working lines. */
export const workingLines = (lines: readonly string[]): string[] => lines.map((l) => l.trim()).filter((l) => l.length > 0);

/**
 * Turns the checker's verdicts into the marks of SPEC section 2:
 * a line that doesn't follow from the line before it is a mistake (the first one, any later one, and a right
 * value reached by a wrong step); a valid step from the student's own wrong line is follow-through.
 */
// @spec S-COLOURS
export function markWorking(problem: string, rawLines: readonly string[]): Marking {
  const lines = workingLines(rawLines);
  const r = checkSolution(problem, lines);
  const unreadable = r.verdicts.filter((v) => v.verdict === "unclear").map((v) => v.line);
  if (unreadable.length)
    return {
      kind: "unreadable",
      lines: unreadable,
      noEquals: unreadable.filter((n) => !lines[n - 1]!.includes("=")),
      otherLetter: unreadable.filter((n) => /[a-wyz]/i.test(lines[n - 1]!)),
    };
  const marks = r.verdicts.map((v): LineMark => (v.verdict === "wrong" ? "mistake" : v.followThrough ? "follow" : "correct"));
  return { kind: "marked", marks, firstMistake: r.firstWrongLine, solved: r.correct };
}
