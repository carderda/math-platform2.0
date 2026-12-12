import { describe, expect, it } from "vitest";
import { checkSolution, conclusionOf, gradeSteps, parseOpRow } from "../src";

/** The first crossed line (a crossed eq line or a wrong-opposite row), as the screen shows it. */
const firstWrong = (p: string, ls: string[]) => checkSolution(p, ls).firstWrongLine;
const rowAt = (p: string, ls: string[], n: number) => gradeSteps(p, ls).steps[n - 1];

describe("[G-ROW] a both-sides row must give the line under it", () => {
  it("[G-ROW] ÷3 to undo +3 is the wrong opposite, even though x = 5 is right", () => {
    const ls = ["-5x -5x", "x + 3 = 8", "÷3 ÷3", "x = 5"];
    expect(rowAt("6x + 3 = 5x + 8", ls, 3)).toMatchObject({ kind: "op", verdict: "wrong-op", undo: "−3" });
    expect(firstWrong("6x + 3 = 5x + 8", ls)).toBe(3);
    expect(checkSolution("6x + 3 = 5x + 8", ls).correct).toBe(false);
  });
  it("[G-ROW] rev 2: ÷4 on −4x = −8 straight to x = 2 is right, as with −x = −2 between (a sign flip needs no row)", () => {
    const head = ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8"];
    expect(rowAt("4x - 1 = 8x - 9", [...head, "/4 /4", "x = 2"], 5)).toMatchObject({ verdict: "ok" });
    expect(checkSolution("4x - 1 = 8x - 9", [...head, "/4 /4", "x = 2"]).correct).toBe(true);
    expect(checkSolution("4x - 1 = 8x - 9", [...head, "/4 /4", "-x = -2", "x = 2"]).correct).toBe(true);
    expect(checkSolution("4x - 1 = 8x - 9", [...head, "÷-4 ÷-4", "x = 2"]).correct).toBe(true);
  });
  it("[G-ROW] +1 where +9 was needed, and −3 to undo 4x, are the wrong opposite", () => {
    expect(rowAt("4x - 1 = 8x - 9", ["-1 = 4x - 9", "+1 +1", "8 = 4x", "x = 2"], 2)).toMatchObject({ verdict: "wrong-op", undo: "+9" });
    expect(rowAt("6x + 8 = 2x + 12", ["-2x -2x", "4x + 8 = 12", "-8 -8", "4x = 4", "-3 -3", "x = 1"], 5)).toMatchObject({ verdict: "wrong-op", aimed: "4x" });
  });
  it("[G-ROW] a right row followed by a line that skips more moves keeps the gap, not a cross", () => {
    const g = gradeSteps("4x - 1 = 8x - 9", ["-8x -8x", "x = 2"]);
    expect(g.firstWrong).toBeNull();
    expect(g.state).toBe("gaps");
  });
  it("[G-ROW] every move shown right is still solved", () => {
    expect(checkSolution("4x - 1 = 8x - 9", ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷(−4) ÷(−4)", "x = 2"]).correct).toBe(true);
    expect(checkSolution("x/2 + 3 = 10", ["-3 -3", "x/2 = 7", "×2 ×2", "x = 14"]).correct).toBe(true);
  });
  it("[G-ROW] ×3/2 reads as × (3/2)", () => {
    expect(parseOpRow("×3/2 ×3/2")).not.toBeNull();
    expect(checkSolution("2x/3 = 4", ["×3/2 ×3/2", "x = 6"]).correct).toBe(true);
  });
});

describe("[G-METHOD] a move written into the line must be the move done", () => {
  it("[G-METHOD] rev 2: x = 4 − 3 under 4x = 4, and x = 8 ÷ 2 under x + 4 = 8, are crossed", () => {
    expect(firstWrong("6x + 8 = 2x + 12", ["-2x -2x", "4x + 8 = 12", "-8 -8", "4x = 4", "x = 4 - 3", "x = 1"])).toBe(5);
    expect(firstWrong("x + 4 = 8", ["x = 8 ÷ 2"])).toBe(1);
  });
  it("[G-METHOD] rev 2: doubling written as adding stays right", () => {
    expect(firstWrong("x/2 = 7", ["x = 7 + 7", "x = 14"])).toBeNull();
  });
});

describe("[G-NONE] rev 2: more ways to write the answer", () => {
  it("[G-NONE] reads the wordings the second review found", () => {
    for (const t of ["there are no solutions", "no real solution", "x = no solution", "5 = 9 false", "5 ≠ 9 so no solution", "0 = 5, false"]) expect(conclusionOf(t), t).toBe("none");
    for (const t of ["x = all real numbers", "x can be any real number", "true for all x", "true, all x", "-8 = -8 true"]) expect(conclusionOf(t), t).toBe("all");
    // G-NONE rev 3 (Carson, 12 Dec 2026): a bare true or false is not a solution.
    for (const t of ["true", "false"]) expect(conclusionOf(t), t).toBeNull();
    for (const t of ["5 = 9", "x = 2", "6(5) + 3 = 5(5) + 8"]) expect(conclusionOf(t), t).toBeNull();
  });
});

describe("[G-ROW] rev 2: every row since the last line", () => {
  it("[G-ROW] ×2 then −3 where −6 was needed is crossed; a +4 row under a line that divided by 4 is a gap", () => {
    expect(rowAt("x/2 - 3 = 4", ["*2 *2", "-3 -3", "x = 14"], 2)).toMatchObject({ verdict: "wrong-op" });
    const g = gradeSteps("16x - 4 = 4x + 80", ["+4 +4", "4x - 1 = x + 20"]);
    expect(g.steps[0]).toMatchObject({ kind: "op", verdict: "ok" });
    expect(g.steps[1]).toMatchObject({ kind: "eq", verdict: "ok", gap: true });
    expect(g.firstWrong).toBeNull();
  });
  it("[G-ROW] ÷5 to cancel +5, then the line −5 gives, is still crossed", () => {
    expect(rowAt("5x + 5 = 25", ["/5 /5", "5x = 20", "/5 /5", "x = 4"], 1)).toMatchObject({ verdict: "wrong-op", undo: "−5" });
  });
});
