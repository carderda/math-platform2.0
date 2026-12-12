import { describe, expect, it } from "vitest";
import { checkSolution, generateWrongSolutions, gradeSteps } from "../src";

const state = (p: string, lines: string[]) => gradeSteps(p, lines).state;

describe("[G-METHOD] a right value reached by a wrong move", () => {
  it("[G-METHOD] x = 4 − 2 under 2x = 4 is crossed: −2 doesn't undo × 2, even though x = 2", () => {
    const g = gradeSteps("2x + 4 = 8", ["-4 -4", "2x = 4", "x = 4 - 2"]);
    expect(g.firstMistake).toBe(3);
    expect(g.state).toBe("mistake");
  });
  it("[G-METHOD] more wrong moves that land on the right value", () => {
    expect(gradeSteps("3x = 15", ["x = 15 - 10"]).firstMistake).toBeNull(); // odd, not this mistake: a gap
    expect(gradeSteps("x + 4 = 12", ["x = 12/4"]).firstMistake).toBe(1);
    expect(gradeSteps("x + 2 = 4", ["x = 4/2"]).firstMistake).toBe(1); // ÷ 2 to undo + 2, lands on x = 2
    expect(gradeSteps("2x = 4", ["2x/2 = 4 - 2"]).firstMistake).toBe(1);
  });
  it("[G-METHOD] the same move done right is not crossed", () => {
    expect(gradeSteps("x + 2 = 4", ["x = 4 - 2", "x = 2"]).firstMistake).toBeNull();
    expect(gradeSteps("2x = 4", ["x = 4/2", "x = 2"]).firstMistake).toBeNull();
    expect(gradeSteps("5 = x + 2", ["5 - 2 = x", "3 = x"]).firstMistake).toBeNull();
    expect(gradeSteps("-10 = 4x", ["-10/4 = x"]).firstMistake).toBeNull();
    expect(gradeSteps("2x + 4 = 8", ["x = (8 - 4)/2", "x = 2"]).firstMistake).toBeNull();
    expect(gradeSteps("x - 4 = 4", ["x = 4 + 4", "x = 8"]).firstMistake).toBeNull();
    // Valid but unusual arithmetic is a gap (write the row), never a cross.
    expect(gradeSteps("x/2 = 7", ["x = 7 + 7"]).steps[0]).toMatchObject({ verdict: "ok", gap: true });
    expect(gradeSteps("2x = 6", ["x = 6 - 3"]).steps[0]).toMatchObject({ verdict: "ok", gap: true });
    // A number that only happens to match the other side is not a move.
    expect(gradeSteps("1 - (x + 3) = 1", ["1 - x - 3 = 1"]).steps[0]).not.toMatchObject({ badMove: true });
    expect(gradeSteps("-4 + x/2 = -8", ["-8 + x = -16"]).steps[0]).not.toMatchObject({ badMove: true });
  });
});

describe("[G-INLINE] moves written into the line", () => {
  it("[G-INLINE] 2·x/2 = 2·7 and (2)x/2 = 7(2) show × 2: no gap", () => {
    expect(state("x/2 = 7", ["2·x/2 = 2·7", "x = 14"])).toBe("solved");
    expect(state("x/2 = 7", ["(2)x/2 = 7(2)", "x = 14"])).toBe("solved");
    expect(state("x/2 = 7", ["2(x/2) = 2(7)", "x = 14"])).toBe("solved");
  });
  it("[G-INLINE] x = 4 − 2 under x + 2 = 4 shows −2: no gap", () => {
    expect(state("x + 2 = 4", ["x = 4 - 2", "x = 2"])).toBe("solved");
  });
  it("[G-INLINE] −5 = −x → 5 = x needs no row", () => {
    expect(state("-5 = -x", ["5 = x"])).toBe("solved");
  });
});

describe("[G-ONE] the checker is the screen's grader", () => {
  it("[G-ONE] 4 = x is finished in both", () => {
    expect(state("2x + 3 = 11", ["-3 -3", "2x = 8", "÷2 ÷2", "4 = x"])).toBe("solved");
    const c = checkSolution("2x + 3 = 11", ["2x = 8", "4 = x"]);
    expect(c.solved).toBe(true);
    expect(c.correct).toBe(true);
  });
  it("[G-ONE] a wrong-opposite row is the first mistake for the checker too, even when x comes out right", () => {
    const c = checkSolution("2x = 4", ["-2 -2", "x = 2"]);
    expect(c.firstWrongLine).toBe(1);
    expect(c.correct).toBe(false);
  });
  it("[G-ONE] rows are read, not 'can't read'", () => {
    const c = checkSolution("4x - 1 = 8x - 9", ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = 2"]);
    expect(c.firstUnclearLine).toBeNull();
    expect(c.correct).toBe(true);
  });
  it("[G-ONE] on every simulated working the checker and the grader name the same first mistake and answer", () => {
    const items = generateWrongSolutions({ seed: 7, perLabel: 6 }).items;
    expect(items.length).toBeGreaterThan(50);
    for (const it of items) {
      const g = gradeSteps(it.problem, it.steps), c = checkSolution(it.problem, it.steps);
      expect(c.firstWrongLine, it.id).toBe(g.firstMistake);
      expect(c.correct, it.id).toBe(g.correct);
    }
  });
});
