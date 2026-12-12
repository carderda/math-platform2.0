import { type Solution, showSolution } from "./solve";
import { gradeSteps } from "./steps";

export { collapseChain, isEqualsChain } from "./chain";

export type Verdict = "ok" | "wrong" | "unclear";

export interface LineVerdict {
  /** 1-based line number within the student's working (the problem itself is line 0). */
  line: number;
  text: string;
  verdict: Verdict;
  /** For "unclear": why the line could not be judged. */
  reason?: string;
  /**
   * Follow-through (yellow): the line is "ok" against the student's own previous line, but its solution
   * set differs from the problem's, because it carries an earlier mistake forward.
   */
  followThrough: boolean;
  /** The line chains = as a running calculation (2x + 3 = 11 − 3 = 8): a mistake, labelled equals-chain. */
  chain?: boolean;
  /** A both-sides row ("-8x -8x"), not an equation. "wrong" only for a wrong-opposite row. */
  row?: boolean;
  /** For a wrong-opposite row: the term added again the way it already is (+8x on 8x), or the wrong operation (−3 on 3x). */
  wrongOp?: "same-term" | "inverse" | "number";
}

export interface CheckResult {
  problemSolution: Solution;
  verdicts: LineVerdict[];
  /** First line the screen crosses: an equation that doesn't follow, a wrong move written into a line, or a wrong-opposite row. */
  firstWrongLine: number | null;
  /** First line that could not be read; null if none. */
  firstUnclearLine: number | null;
  /** Solution set of the last equation that could be read; null if none could be read. */
  finalAnswer: Solution | null;
  /** The last solving line is x alone and a number in simplest form, on either side ("x = 4", "4 = x"). */
  solved: boolean;
  /** No crossed line, solved, and the answer matches the problem's. Missing both-sides rows don't count here. */
  correct: boolean;
}

/**
 * The checker the classifier and the eval read (G-ONE). It is the step grader's verdicts, line for line, so the
 * first mistake and "finished" can never differ from what the student is shown. Only the FIRST error is an error;
 * later lines are judged against the student's own previous line (follow-through). Unreadable lines are
 * "unclear", never "wrong".
 */
// @spec G-ONE
export function checkSolution(problem: string, lines: readonly string[]): CheckResult {
  const g = gradeSteps(problem, lines);
  const verdicts: LineVerdict[] = g.steps.map((s, i): LineVerdict => {
    const base = { line: i + 1, text: lines[i]!, followThrough: false };
    if (s.kind === "unclear") return { ...base, verdict: "unclear", reason: s.reason };
    if (s.kind === "op") return s.verdict === "wrong-op" ? { ...base, verdict: "wrong", row: true, wrongOp: s.wrongOp } : { ...base, verdict: "ok", row: true };
    return { ...base, verdict: s.verdict, followThrough: s.followThrough, ...(s.chain ? { chain: true } : {}) };
  });
  const unclear = verdicts.find((v) => v.verdict === "unclear");
  return {
    problemSolution: g.problemSolution,
    verdicts,
    firstWrongLine: g.firstWrong,
    firstUnclearLine: unclear ? unclear.line : null,
    finalAnswer: g.finalAnswer,
    solved: g.finished,
    correct: g.correct,
  };
}

export const describeAnswer = (r: CheckResult): string => (r.finalAnswer ? showSolution(r.finalAnswer) : "unreadable");
