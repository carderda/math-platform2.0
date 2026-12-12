import { describe, expect, it } from "vitest";
import { checkSolution, conclusionOf, gradeSteps, makeRng, makeSpecialProblem, solveText, wrongTerm } from "../src";

const marks = (p: string, ls: string[]) => gradeSteps(p, ls).steps.map((s) => (s.kind === "eq" ? (s.verdict === "wrong" ? "✕" : s.gap ? "gap" : "ok") : s.kind === "op" ? s.verdict : "?"));

describe("[G-NONE] no solution or every x", () => {
  it("[G-NONE] reads the answer in words, the ways a Grade 8 student writes it", () => {
    for (const t of ["no solution", "No solutions.", "so no solution", "there is no solution"]) expect(conclusionOf(t), t).toBe("none");
    for (const t of ["all x", "All x.", "every x", "infinitely many solutions", "Infinitely many", "all real numbers", "x can be any number"]) expect(conclusionOf(t), t).toBe("all");
    // G-NONE rev 3: "all" is how students answer "which x?", so it is read as every x.
    for (const t of ["x = 2", "no", "solution", "-2x -2x"]) expect(conclusionOf(t), t).toBeNull();
  });
  it("[G-NONE] 3 = 5 then no solution is solved and correct; the checker agrees (G-ONE)", () => {
    const p = "2x + 3 = 2x + 5", ls = ["-2x -2x", "3 = 5", "no solution"];
    const g = gradeSteps(p, ls);
    expect(g).toMatchObject({ state: "solved", finished: true, correct: true, firstWrong: null });
    expect(checkSolution(p, ls)).toMatchObject({ correct: true, solved: true, firstWrongLine: null });
  });
  it("[G-NONE] 6 = 6 in an every-x working is a step, not a check line, and all x finishes it", () => {
    const p = "3(x + 2) = 3x + 6", ls = ["3x + 6 = 3x + 6", "-3x -3x", "6 = 6", "infinitely many solutions"];
    expect(gradeSteps(p, ls).steps[2]).toMatchObject({ kind: "eq", verdict: "ok" });
    expect(gradeSteps(p, ls).steps[2]).not.toHaveProperty("check");
    expect(gradeSteps(p, ls)).toMatchObject({ state: "solved", correct: true });
    // x = x already reads as every x
    expect(gradeSteps(p, ["3x + 6 = 3x + 6", "-6 -6", "3x = 3x", "÷3 ÷3", "x = x", "all x"]).state).toBe("solved");
  });
  it("[G-NONE] stopping on the numbers-only line is NOT FINISHED and asks for the answer in words", () => {
    expect(gradeSteps("2x + 3 = 2x + 5", ["-2x -2x", "3 = 5"])).toMatchObject({ state: "unfinished", finished: false, needs: "words" });
    expect(gradeSteps("2x + 3 = 7", ["-3 -3", "2x = 4"])).toMatchObject({ state: "unfinished", needs: "x" });
  });
  it("[G-NONE] a wrong answer line is crossed: all x after 3 = 5, x = 0 after 3 = 5, no solution after x = 4", () => {
    expect(marks("2x + 3 = 2x + 5", ["-2x -2x", "3 = 5", "all x"])).toEqual(["ok", "ok", "✕"]);
    expect(marks("2x + 3 = 2x + 5", ["-2x -2x", "3 = 5", "x = 0"])).toEqual(["ok", "ok", "✕"]);
    expect(marks("2x = 8", ["÷2 ÷2", "x = 4", "no solution"])).toEqual(["ok", "ok", "✕"]);
  });
  it("[G-NONE] the numbers must be what the moves give: 3 = 7 after −2x on 2x + 3 = 2x + 5 is a slip", () => {
    expect(marks("2x + 3 = 2x + 5", ["-2x -2x", "3 = 7", "no solution"])).toEqual(["ok", "✕", "ok"]);
    // ...while −3, ÷2 and swapping sides keep it right
    expect(marks("2x + 3 = 2x + 5", ["-2x -2x", "3 = 5", "-3 -3", "0 = 2", "no solution"])).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(marks("4x + 6 = 4x + 10", ["÷2 ÷2", "2x + 3 = 2x + 5", "-2x -2x", "3 = 5", "no solution"])).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(marks("2x + 3 = 2x + 5", ["2x + 5 = 2x + 3", "-2x -2x", "5 = 3", "no solution"])).toEqual(["ok", "ok", "ok", "ok"]);
  });
  it("[G-NONE] answering straight from a line that still has x leaves a move unshown (gap), like answer-only work", () => {
    expect(marks("2x + 3 = 2x + 5", ["no solution"])).toEqual(["gap"]);
  });
  it("[G-NONE] the wrong term is found on lines of an every-x or no-solution working", () => {
    expect(wrongTerm("3(x + 2) = 3x + 6", "3x + 2 = 3x + 6")).toMatchObject({ term: { text: "+ 2" }, corrected: "3x + 6 = 3x + 6" });
    expect(wrongTerm("2x + 3 = 2x + 5", "3 = 7")).toMatchObject({ term: { text: "7" }, corrected: "3 = 5" });
    expect(wrongTerm("2x + 3 = 2x + 5", "3 = 5")).toBeNull();
  });
});

describe("[G-MIX] problems with no solution or every x", () => {
  it("[G-MIX] makeSpecialProblem gives the asked kind, shaped like the one-answer problems", () => {
    const rng = makeRng(7);
    for (let i = 0; i < 60; i++) {
      const kind = i % 2 ? "none" : "all";
      const p = makeSpecialProblem(kind, rng);
      expect(solveText(p).kind, p).toBe(kind);
      expect(p).toMatch(/x.*=.*x/); // x on both sides, so it doesn't give itself away
    }
  });
});
