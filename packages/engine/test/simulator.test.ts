import { describe, expect, it } from "vitest";
import {
  FAMILIES,
  MISCONCEPTION_IDS,
  SIMULATED_BUGS,
  checkSolution,
  generateCorrect,
  generateWrongSolutions,
  makeProblem,
  makeRng,
  parseEquation,
  renderEq,
  runProcedure,
} from "../src";

const PER_LABEL = 40;
const gen = generateWrongSolutions({ seed: 7, perLabel: PER_LABEL });

describe("problem generator [E-GEN]", () => {
  it("renders to text the parser accepts, with the intended unique integer solution", () => {
    const rng = makeRng(3);
    for (const family of FAMILIES) {
      let seen = 0;
      for (let i = 0; i < 300 && seen < 25; i++) {
        const made = makeProblem(family, rng);
        if (!made) continue;
        seen++;
        const text = renderEq(made.problem.eq);
        expect(() => parseEquation(text)).not.toThrow();
        const r = checkSolution(text, runProcedure(made.problem)?.lines ?? []);
        expect(r.problemSolution?.kind).toBe("unique");
      }
      expect(seen, family).toBeGreaterThan(0);
    }
  });
});

describe("buggy-procedure simulator [E-SIM]", () => {
  it("emits at least the target number of verified items for every label", () => {
    for (const label of SIMULATED_BUGS) {
      expect(gen.items.filter((i) => i.label === label).length, label).toBe(PER_LABEL);
    }
  });

  it("every item: 3–5 lines, final answer wrong, checker's first wrong line equals the injected line", () => {
    for (const it of gen.items) {
      expect(it.steps.length, it.id).toBeGreaterThanOrEqual(3);
      expect(it.steps.length, it.id).toBeLessThanOrEqual(5);
      const r = checkSolution(it.problem, it.steps);
      expect(r.solved, it.id).toBe(true);
      expect(r.correct, it.id).toBe(false);
      expect(r.firstWrongLine, it.id).toBe(it.first_wrong_line);
      expect(it.student_answer, it.id).not.toBe(it.correct_answer);
    }
  });

  it("every line before the bug is judged ok (the student is only wrong from the injected line)", () => {
    for (const it of gen.items) {
      const r = checkSolution(it.problem, it.steps);
      for (const v of r.verdicts.slice(0, (it.first_wrong_line ?? 1) - 1)) expect(v.verdict, it.id).toBe("ok");
    }
  });

  it("follow-through: lines after the bug are consistent with the student's own previous line", () => {
    for (const it of gen.items) {
      const r = checkSolution(it.problem, it.steps);
      for (const v of r.verdicts.slice(it.first_wrong_line ?? 0)) expect(v.verdict, it.id).toBe("ok");
    }
  });

  it("is de-duplicated and deterministic by seed", () => {
    const keys = gen.items.map((i) => `${i.problem}|${i.label}|${i.steps.join("/")}`);
    expect(new Set(keys).size).toBe(keys.length);
    const again = generateWrongSolutions({ seed: 7, perLabel: PER_LABEL });
    expect(again.items).toEqual(gen.items);
    expect(generateWrongSolutions({ seed: 8, perLabel: 5 }).items).not.toEqual(gen.items.slice(0, 5));
  });

  it("covers several problem families per label (not one template)", () => {
    for (const label of SIMULATED_BUGS.filter((l) => l !== "arithmetic-slip")) {
      const fams = new Set(gen.items.filter((i) => i.label === label).map((i) => i.family));
      // these bugs can only occur in one kind of problem, so they are judged on distinct problems instead
      const singleKind = ["distribute-first", "minus-bracket", "divide-some-terms", "fraction-one-term"].includes(label);
      if (!singleKind) expect(fams.size, label).toBeGreaterThanOrEqual(2);
      const problems = new Set(gen.items.filter((i) => i.label === label).map((i) => i.problem));
      expect(problems.size, label).toBeGreaterThanOrEqual(25);
    }
  });
});

describe("correct generator [E-GEN]", () => {
  it("emits correct 3–5 line solutions the checker accepts", () => {
    const items = generateCorrect({ seed: 7, count: 40 });
    expect(items.length).toBe(40);
    for (const it of items) {
      const r = checkSolution(it.problem, it.steps);
      expect(r.correct, it.id).toBe(true);
      expect(r.firstWrongLine, it.id).toBeNull();
      expect(it.steps.length).toBeGreaterThanOrEqual(3);
      expect(it.steps.length).toBeLessThanOrEqual(5);
    }
  });

  it("[T-SIM] simulates every type except equals-chain, which the checker labels itself", () => {
    expect([...SIMULATED_BUGS].sort()).toEqual([...MISCONCEPTION_IDS.filter((l) => l !== "equals-chain"), "arithmetic-slip"].sort());
    const one = (label: string) => gen.items.find((i) => i.label === label)!;
    // wrong-inverse-op: ax = b answered as b − a; divide-wrong-way: as a/b
    for (const label of ["wrong-inverse-op", "divide-wrong-way", "detached-minus"]) expect(one(label), label).toBeTruthy();
  });
});
