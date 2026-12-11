import { describe, expect, it } from "vitest";
import { Q, checkSolution, parseEquation, parseExpr, showSolution, solveText } from "../src";

describe("parser [E-PARSE]", () => {
  it("reads implicit multiplication, brackets, fractions and unary minus", () => {
    expect(parseExpr("3(x + 4)")).toEqual({ a: Q.of(3), b: Q.of(12) });
    expect(parseExpr("(2x)/3 + 1").a.eq(Q.of(2, 3))).toBe(true);
    expect(parseExpr("10 - (x - 3)").a.eq(Q.of(-1))).toBe(true);
    expect(parseExpr("10 - (x - 3)").b.eq(Q.of(13))).toBe(true);
    expect(parseExpr("-4x + 6").a.eq(Q.of(-4))).toBe(true);
    expect(parseExpr("0.5x").a.eq(Q.of(1, 2))).toBe(true);
    expect(parseExpr("2−x").a.eq(Q.of(-1))).toBe(true);
  });

  it("rejects what it cannot read", () => {
    expect(() => parseExpr("x * x")).toThrow();
    expect(() => parseExpr("3 / x")).toThrow();
    expect(() => parseExpr("2 +")).toThrow();
    expect(() => parseExpr("2y")).toThrow();
    expect(() => parseEquation("2x + 1")).toThrow();
    expect(() => parseEquation("1 = 2 = 3")).toThrow();
  });
});

describe("solver [E-SOLVE]", () => {
  it("solves exactly", () => {
    expect(showSolution(solveText("4x + 7 = 2x + 19"))).toBe("6");
    expect(showSolution(solveText("3x = 4"))).toBe("4/3");
    expect(showSolution(solveText("x + 1 = x + 2"))).toBe("no solution");
    expect(showSolution(solveText("2(x + 1) = 2x + 2"))).toBe("all x");
  });
});

describe("step checker [E-CHECK]", () => {
  it("accepts a correct solution", () => {
    const r = checkSolution("4x + 7 = 2x + 19", ["4x - 2x = 19 - 7", "2x = 12", "x = 6"]);
    expect(r.firstWrongLine).toBeNull();
    expect(r.correct).toBe(true);
  });

  it("reports only the first wrong line and follows through", () => {
    const r = checkSolution("4x + 7 = 2x + 19", ["4x = 2x + 19 + 7", "4x - 2x = 26", "2x = 26", "x = 13"]);
    expect(r.firstWrongLine).toBe(1);
    expect(r.verdicts.map((v) => v.verdict)).toEqual(["wrong", "ok", "ok", "ok"]);
    expect(r.solved).toBe(true);
    expect(r.correct).toBe(false);
  });

  it("marks unreadable lines unclear, never wrong", () => {
    const r = checkSolution("2x + 1 = 5", ["2x = 4 ???", "x = 2"]);
    expect(r.verdicts[0]?.verdict).toBe("unclear");
    expect(r.firstWrongLine).toBeNull();
    expect(r.firstUnclearLine).toBe(1);
    expect(r.verdicts[1]?.verdict).toBe("ok");
  });

  it("does not count a correct but unsolved working as solved", () => {
    const r = checkSolution("2x + 1 = 5", ["2x = 4"]);
    expect(r.firstWrongLine).toBeNull();
    expect(r.solved).toBe(false);
    expect(r.correct).toBe(false);
  });
});

describe("[T-CHAIN] = used as 'gives'", () => {
  it("[T-CHAIN] a chained line is a mistake, not 'can't read'; later lines are judged against the last true equation", () => {
    const r = checkSolution("2x + 3 = 11", ["2x + 3 = 11 - 3 = 8", "2x = 8", "x = 4"]);
    expect(r.firstWrongLine).toBe(1);
    expect(r.firstUnclearLine).toBeNull();
    expect(r.verdicts[0]).toMatchObject({ verdict: "wrong", chain: true });
    expect(r.verdicts[1]!.verdict).toBe("ok");
  });
  it("[T-CHAIN] a true chain (x = 8/4 = 2) is right: it means first = last", () => {
    const r = checkSolution("4x = 8", ["x = 8/4 = 2"]);
    expect(r.firstWrongLine).toBeNull();
    expect(r.verdicts[0]).toMatchObject({ verdict: "ok" });
    expect(r.correct).toBe(true);
  });
  it("[T-CHAIN] an empty piece is still unreadable", () => {
    expect(checkSolution("2x = 8", ["x = = 4"]).firstUnclearLine).toBe(1);
  });
});
