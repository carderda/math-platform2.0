import { NonLinearError, ParseError, parseEquation, parseExpr } from "./parse";
import { type Solution, isSolvedForm, sameSolution, showSolution, solveEquation } from "./solve";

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
}

/**
 * A line with two or more = whose every piece is a readable expression: = used as "gives".
 * @spec T-CHAIN
 */
export function isEqualsChain(text: string): boolean {
  const parts = text.split("=");
  if (parts.length < 3) return false;
  try {
    for (const p of parts) parseExpr(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * A true chain, the way Year 7s simplify an answer ("x = 8/4 = 2"): every piece after the first has the same value,
 * so the line means "first = last". Returns that equation, or null when the pieces differ (equals as "answer").
 */
// @spec T-CHAIN
export function collapseChain(text: string): string | null {
  const parts = text.split("=");
  if (parts.length < 3) return null;
  try {
    const vals = parts.slice(1).map((p) => parseExpr(p));
    const last = vals[vals.length - 1]!;
    if (!vals.every((v) => v.a.eq(last.a) && v.b.eq(last.b))) return null;
    return `${parts[0]!.trim()} = ${parts[parts.length - 1]!.trim()}`;
  } catch {
    return null;
  }
}

export interface CheckResult {
  problemSolution: Solution;
  verdicts: LineVerdict[];
  /** First line whose solution set differs from the line before it; null if none. */
  firstWrongLine: number | null;
  /** First line that could not be parsed or is not linear; null if none. */
  firstUnclearLine: number | null;
  /** Solution set of the last line that could be read; null if no line could be read. */
  finalAnswer: Solution | null;
  /** True if the last line is exactly "x = c". */
  solved: boolean;
  /** No wrong line, solved, and the answer matches the problem's solution. */
  correct: boolean;
}

/**
 * Deterministic step check: each line must have the same solution set as the line before it
 * (the problem for line 1). After a wrong line, later lines are judged against the student's own
 * previous line ("follow-through"), so only the FIRST error is reported as an error.
 * Unreadable lines are "unclear", never "wrong".
 */
export function checkSolution(problem: string, lines: readonly string[]): CheckResult {
  const problemSolution = solveEquation(parseEquation(problem));
  const verdicts: LineVerdict[] = [];
  let prev = problemSolution;
  let finalAnswer: Solution | null = null;
  let firstWrongLine: number | null = null;
  let firstUnclearLine: number | null = null;
  let solved = false;

  for (const [i, text] of lines.entries()) {
    const line = i + 1;
    try {
      const chained = collapseChain(text);
      const eq = parseEquation(chained ?? text);
      // A check (x put back in, both sides equal): right, and changes nothing (G-MOVE, Year 7 checks).
      if (eq.lhs.a.isZero() && eq.rhs.a.isZero() && eq.lhs.b.eq(eq.rhs.b)) {
        verdicts.push({ line, text, verdict: "ok", followThrough: false });
        continue;
      }
      const sol = solveEquation(eq);
      const verdict: Verdict = sameSolution(sol, prev) ? "ok" : "wrong";
      if (chained && verdict === "wrong") throw new ParseError("= used as 'gives'"); // handled as an equals-chain below
      if (verdict === "wrong" && firstWrongLine === null) firstWrongLine = line;
      const followThrough = verdict === "ok" && !sameSolution(sol, problemSolution); // @spec E-TERM
      verdicts.push({ line, text, verdict, followThrough });
      prev = sol;
      finalAnswer = sol;
      solved = isSolvedForm(eq);
    } catch (e) {
      if (!(e instanceof ParseError || e instanceof NonLinearError || e instanceof RangeError)) throw e;
      if (isEqualsChain(text)) {
        // Wrong, never "can't read"; later lines are judged against the last true equation.
        if (firstWrongLine === null) firstWrongLine = line;
        verdicts.push({ line, text, verdict: "wrong", followThrough: false, chain: true });
        solved = false;
        continue;
      }
      if (firstUnclearLine === null) firstUnclearLine = line;
      verdicts.push({ line, text, verdict: "unclear", reason: e.message, followThrough: false });
      solved = false;
    }
  }

  const correct = firstWrongLine === null && solved && finalAnswer !== null && sameSolution(finalAnswer, problemSolution);
  return { problemSolution, verdicts, firstWrongLine, firstUnclearLine, finalAnswer, solved, correct };
}

export const describeAnswer = (r: CheckResult): string => (r.finalAnswer ? showSolution(r.finalAnswer) : "unreadable");
