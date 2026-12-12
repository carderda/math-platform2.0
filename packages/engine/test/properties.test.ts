/**
 * Property tests: the grader checked against generated working, not hand-picked examples (round 3 review). Every
 * failure prints the problem and lines so it can be pasted into the app.
 */
import { describe, expect, it } from "vitest";
import { gradeSteps } from "../src";
import { type Case, detourCases, rowMismatchCases, rowThenSkipCases, validCases, wrongRowCases } from "./gen-working";

const N = 400;
const show = (c: Case, why: string): string => `${c.name}\n  ${c.problem}\n  ${c.lines.join("\n  ")}\n  -> ${why}`;

/** Runs every case, collects the ones that break the rule, and shows the first few. */
function expectAll(cases: Case[], bad: (c: Case) => string | null): void {
  const fails: string[] = [];
  for (const c of cases) {
    let why: string | null;
    try {
      why = bad(c);
    } catch (e) {
      why = `threw ${(e as Error).message}`;
    }
    if (why) fails.push(show(c, why));
  }
  expect(fails.length, `${fails.length}/${cases.length} failed, first:\n${fails.slice(0, 4).join("\n\n")}`).toBe(0);
}

describe("[G-ROW] [G-METHOD] generated working", () => {
  it("[G-ROW] valid working, every move shown, is never crossed, never unreadable, and is solved", () => {
    expectAll(validCases(1, N), (c) => {
      const g = gradeSteps(c.problem, c.lines);
      const unclear = g.steps.findIndex((s) => s.kind === "unclear");
      if (unclear >= 0) return `line ${unclear + 1} unreadable`;
      if (g.firstWrong !== null) return `line ${g.firstWrong} crossed`;
      if (g.firstMistake !== null) return `line ${g.firstMistake} wrong`;
      if (!g.correct) return "not correct";
      return null;
    });
  });

  it("[G-ROW] a wrong row is crossed even when the lines under it give the right x", () => {
    expectAll(wrongRowCases(2, N), (c) => {
      const g = gradeSteps(c.problem, c.lines);
      if (g.correct) return "marked correct";
      if (g.firstWrong === null) return "nothing crossed";
      return null;
    });
  });

  it("[G-ROW] a right row followed by a line that skips another move is a gap, never a cross", () => {
    expectAll(rowThenSkipCases(4, N), (c) => {
      const g = gradeSteps(c.problem, c.lines);
      if (g.firstWrong !== null) return `line ${g.firstWrong} crossed`;
      if (g.firstMistake !== null) return `line ${g.firstMistake} wrong`;
      if (!g.steps.some((s) => s.kind === "eq" && s.gap)) return "no gap";
      return null;
    });
  });

  it("[G-ROW] a right row whose line did a different move is never called the wrong opposite", () => {
    expectAll(rowMismatchCases(5, N), (c) => {
      const s0 = gradeSteps(c.problem, c.lines).steps[0]!;
      return s0.kind === "op" && s0.verdict === "wrong-op" ? `row marked wrong opposite (undo ${s0.undo})` : null;
    });
  });

  it("[G-EXTRA] a detour (×m then ÷m) is right but flagged as an extra move", () => {
    expectAll(detourCases(3, N), (c) => {
      const g = gradeSteps(c.problem, c.lines);
      if (g.firstWrong !== null) return `line ${g.firstWrong} crossed`;
      if (!g.steps.some((s) => s.kind === "op" && s.extra)) return "no extra move flagged";
      return null;
    });
  });
});

describe("[G-ROW] fractional terms in a row (8.EE.C.7b)", () => {
  it.each([
    ["-x/4 -x/4", "x/4 - 2 = -5"],
    ["-1/4x -1/4x", "x/4 - 2 = -5"],
    ["- x/4   - x/4", "x/4 - 2 = -5"],
  ])("[G-ROW] %s under x/2 - 2 = x/4 - 5 is read and right", (r, next) => {
    const g = gradeSteps("x/2 - 2 = x/4 - 5", [r, next]);
    expect(g.steps[0]).toMatchObject({ kind: "op", verdict: "ok" });
    expect(g.firstWrong).toBeNull();
  });
});
