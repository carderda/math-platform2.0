import { describe, expect, it } from "vitest";
import { checkSolution, generateWrongSolutions, sameSolution, solveText, splitTerms, wrongTerm } from "../src";

describe("which term differs [E-TERM]", () => {
  // [previous line, wrong line, the wrong term as written, the corrected line]
  const cases: [string, string, string, string, string][] = [
    ["transpose-sign", "4x + 7 = 2x + 19", "4x = 2x + 19 + 7", "+ 7", "4x = 2x + 19 - 7"],
    ["one-side-only (solve)", "3x = 12", "x = 12", "12", "x = 4"],
    ["distribute-first", "3(x + 4) = 21", "3x + 4 = 21", "+ 4", "3x + 12 = 21"],
    ["minus-bracket", "10 - (x - 3) = 4", "10 - x - 3 = 4", "- 3", "10 - x + 3 = 4"],
    ["combine-unlike", "4x + 3 = 11", "7x = 11", "7x", "11/2x = 11"],
    ["divide-some-terms", "4x + 12 = 28", "x + 12 = 7", "+ 12", "x + 3 = 7"],
    ["fraction-one-term", "(2x)/3 + 4 = 10", "2x + 4 = 30", "+ 4", "2x + 12 = 30"],
    ["neg-coef-sign", "-3x = 15", "x = 5", "5", "x = -5"],
    ["arithmetic-slip", "4x - 2x = 26", "3x = 26", "3x", "2x = 26"],
  ];

  for (const [name, prev, line, term, corrected] of cases) {
    it(`${name}: ${line}`, () => {
      const r = wrongTerm(prev, line);
      expect(r?.term.text).toBe(term);
      expect(line.slice(r!.term.start, r!.term.end)).toBe(term);
      expect(r?.corrected).toBe(corrected);
      expect(sameSolution(solveText(r!.corrected), solveText(prev))).toBe(true);
    });
  }

  it("returns null for a line that follows, and for a dropped term it cannot pin on one term", () => {
    expect(wrongTerm("2x + 1 = 5", "2x = 4")).toBeNull();
    expect(wrongTerm("2x + 1 = 5", "2x = 4 ???")).toBeNull();
    expect(wrongTerm("7x + 3 = 2x + 18", "7x + 3 = 18")).toBeNull();
  });

  it("on every simulated wrong line: when a term is blamed, fixing only that term makes the line follow", () => {
    const { items } = generateWrongSolutions({ seed: 7, perLabel: 40 });
    let blamed = 0;
    for (const item of items) {
      const n = item.first_wrong_line!;
      const prev = n === 1 ? item.problem : item.steps[n - 2]!;
      const line = item.steps[n - 1]!;
      const r = wrongTerm(prev, line);
      if (!r) {
        // Allowed only when a term was dropped: every term left on the line is carried over unchanged.
        const before = splitTerms(prev)!;
        const carried = splitTerms(line)!.every((t) => before.some((p) => p.side === t.side && p.value.a.eq(t.value.a) && p.value.b.eq(t.value.b)));
        expect(carried, `${item.id}: ${prev} -> ${line}`).toBe(true);
        continue;
      }
      blamed++;
      expect(sameSolution(solveText(r.corrected), solveText(prev)), item.id).toBe(true);
    }
    expect(blamed / items.length).toBeGreaterThan(0.9);
  });
});

describe("follow-through verdict [E-TERM]", () => {
  it("marks lines after the first mistake that follow from it as follow-through, not the mistake or correct lines", () => {
    const r = checkSolution("4x + 7 = 2x + 19", ["4x - 2x = 19 - 7", "2x = 26", "x = 13"]);
    expect(r.verdicts.map((v) => [v.verdict, v.followThrough])).toEqual([
      ["ok", false],
      ["wrong", false],
      ["ok", true],
    ]);
  });

  it("never marks a correct solution or an unreadable line as follow-through", () => {
    const ok = checkSolution("2x + 1 = 5", ["2x = 4", "x = 2"]);
    expect(ok.verdicts.every((v) => !v.followThrough)).toBe(true);
    const unclear = checkSolution("2x + 1 = 5", ["2x = 6", "x = 3 ???"]);
    expect(unclear.verdicts.map((v) => v.followThrough)).toEqual([false, false]);
  });
});
