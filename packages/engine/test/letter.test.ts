/**
 * V-LETTER: the same maths in another letter gets the same marks. Every generated, benchmark and held-out working is
 * rewritten in every other letter and must come back identical, word for word, once the letter is swapped back.
 * (The hand-written cases run in another letter in letter-suites.test.ts.)
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkSolution, expectedBefore, generateWrongSolutions, gradeSteps, letterOf, nameLetter, showSolution, solveText, swapLetter } from "../src";
import { type Case, validCases, wrongRowCases } from "./gen-working";

const LETTERS = [..."abcdefghijklmnopqrstuvwyz"];
const bench = (f: string): Case[] =>
  (JSON.parse(readFileSync(new URL(`../../../data/benchmark/${f}.json`, import.meta.url), "utf8")) as { items: { id: string; problem: string; steps: string[] }[] }).items.map((i) => ({
    name: i.id, problem: i.problem, lines: i.steps,
  }));
/** Answers in words, check lines, lines in the wrong letter and nonsense, after a working that reaches them. */
const ENDINGS = ["no solution", "all x", "every x", "no x works", "x = all real numbers", "33 = 33 true", "x", "y = 2", "a = 2", "= 5", "x x", "xx = 4", "idk", "it's all x", "2x = 4 = x"];
const CASES: Case[] = [
  ...validCases(21, 60),
  ...wrongRowCases(22, 60),
  ...generateWrongSolutions({ seed: 23, perLabel: 4 }).items.map((i) => ({ name: i.id, problem: i.problem, lines: i.steps })),
  ...bench("benchmark"),
  ...bench("heldout-v1"),
  ...ENDINGS.flatMap((e) => [
    { name: e, problem: "2x + 3 = 2x + 5", lines: ["-2x -2x", "3 = 5", e] },
    { name: e, problem: "7x - 8 + 4x = 11x - 8", lines: ["-11x -11x", "-8 = -8", e] },
    { name: e, problem: "6x + 3 = 5x + 8", lines: ["-5x -5x", "x + 3 = 8", e] },
  ]),
];

describe("[V-LETTER] any letter a-z is the variable", () => {
  it("[V-LETTER] 3y + 2 = 11 solves to y = 3", () => {
    expect(showSolution(solveText("3y + 2 = 11"))).toBe("3");
    expect(gradeSteps("3y + 2 = 11", ["-2 -2", "3y = 9", "÷3 ÷3", "y = 3"]).state).toBe("solved");
    expect(gradeSteps("3y + 2 = 11", ["3y = 13"]).firstMistake).toBe(1);
    expect(showSolution(solveText("2n + 4 = 2(n + 2)"), "n")).toBe("all n");
  });

  it.each(LETTERS)("[V-LETTER] every grader case gets the same marks in %s", (L) => {
    for (const c of CASES) {
      const p = swapLetter(c.problem, L), ls = c.lines.map((l) => swapLetter(l, L));
      const x = gradeSteps(c.problem, c.lines), g = gradeSteps(p, ls);
      const at = `${p} | ${ls.join(" | ")}`;
      const bare = (r: typeof g) => ({ ...r, tip: null, steps: r.steps.map((s) => ({ ...s, undo: undefined, aimed: undefined, reason: undefined })) });
      expect(bare(g), at).toEqual(bare(x));
      // What the grader writes back is in the question's letter.
      for (const [i, s] of g.steps.entries()) {
        const was = x.steps[i]!;
        if (s.kind === "op" && was.kind === "op") expect([s.undo, s.aimed], at).toEqual([was.undo, was.aimed].map((t) => t && swapLetter(t, L)));
      }
      const words = (t: typeof g.tip) => (t?.kind === "collect" ? [t.op, t.terms, t.next] : t ? [t.op] : []);
      expect(words(g.tip), at).toEqual(words(x.tip).map((t) => swapLetter(t, L)));
      const k = checkSolution(p, ls), kx = checkSolution(c.problem, c.lines);
      expect([k.firstWrongLine, k.correct, k.solved], at).toEqual([kx.firstWrongLine, kx.correct, kx.solved]);
      const e = expectedBefore(c.problem, c.lines, c.lines.length);
      expect(expectedBefore(p, ls, ls.length), at).toBe(e && swapLetter(e, L));
    }
  });

  it("[V-LETTER] two letters in one question are refused, with the reason", () => {
    const why = "Two letters, so there's no single answer. Use one.";
    for (const p of ["2x + y = 4", "3a = b", "y + 2 = 2x"]) {
      expect(() => letterOf(p), p).toThrow(why);
      expect(() => gradeSteps(p, []), p).toThrow(why);
      expect(() => solveText(p), p).toThrow(why);
    }
  });

  it("[V-LETTER] a line in another letter can't be read; it is not a mistake", () => {
    for (const [p, l] of [["3y + 2 = 11", "3x = 9"], ["3x + 2 = 11", "3y = 9"], ["3y + 2 = 11", "3n = 9"]] as const) {
      const g = gradeSteps(p, [l]);
      expect(g.steps[0]!.kind, l).toBe("unclear");
      expect(g.firstMistake, l).toBeNull();
    }
  });

  it("[V-LETTER] letterOf reads capitals as the same letter, and x when there is none", () => {
    expect(letterOf("3Y + 2 = y")).toBe("y");
    expect(letterOf("3 = 5")).toBe("x");
  });

  it("[V-LETTER] swapping twice gives back what was typed, and never touches a word", () => {
    const typed = ["no solution", "all y", "it's true", "don't know", "a = 4", "identity", "2yy", "xy", "x = y", "every n works", "÷4 ÷4", "can’t"];
    for (const L of LETTERS) for (const t of typed) expect(swapLetter(swapLetter(t, L), L), `${L}: ${t}`).toBe(t);
    for (const L of LETTERS) expect(swapLetter("no solution", L)).toBe("no solution");
    expect(swapLetter("it's true", "s")).toBe("it's true");
    expect(swapLetter("don’t", "t")).toBe("don’t");
  });

  it("[V-LETTER] our own sentences name the letter without touching the words around it", () => {
    expect(nameLetter("Pick any x, say 1. 3x means 3 times x.", "a")).toBe("Pick any a, say 1. 3a means 3 times a.");
    expect(nameLetter("An x-term and a number. Add an x-term.", "y")).toBe("A y-term and a number. Add a y-term.");
    expect(nameLetter("An x-term", "n")).toBe("An n-term");
    expect(nameLetter("example: next, extra", "y")).toBe("example: next, extra");
  });
});
