import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MISCONCEPTIONS, TAXONOMY_VERSION, checkSolution, showSolution } from "../src";

interface Item {
  id: string;
  split: "dev" | "heldout" | "correct";
  problem: string;
  steps: string[];
  correct_answer: string;
  student_answer: string;
  label: string;
  first_wrong_line: number | null;
  errors: { label: string; line: number }[];
}
const bench = JSON.parse(readFileSync(new URL("../../../data/benchmark/benchmark.json", import.meta.url), "utf8")) as {
  taxonomy_version: string;
  items: Item[];
};

describe("benchmark v0 (50 hand-built items) against the deterministic checker [E-CHECK]", () => {
  it("has the agreed shape: 30 dev, 10 held-out wrong, 10 correct", () => {
    const n = (s: string) => bench.items.filter((i) => i.split === s).length;
    expect([n("dev"), n("heldout"), n("correct")]).toEqual([30, 10, 10]);
    // v0 was labelled under linear-misconceptions-0; v1 only adds ids, so its labels still mean the same thing.
    expect(bench.taxonomy_version).toBe("linear-misconceptions-0");
    expect(TAXONOMY_VERSION).toBe("linear-misconceptions-1");
  });

  it("uses only labels the taxonomy knows [E-TAXON]", () => {
    const known = new Set([...Object.keys(MISCONCEPTIONS), "arithmetic-slip", "correct"]);
    for (const it of bench.items) {
      expect(known.has(it.label), `${it.id} label ${it.label}`).toBe(true);
      for (const e of it.errors) expect(known.has(e.label), `${it.id} error ${e.label}`).toBe(true);
    }
  });

  for (const item of bench.items) {
    it(`${item.id} (${item.split}, ${item.label}): checker finds line ${item.first_wrong_line ?? "none"}`, () => {
      const r = checkSolution(item.problem, item.steps);
      expect(r.firstWrongLine).toBe(item.first_wrong_line);
      expect(r.firstUnclearLine).toBeNull();
      expect(r.solved).toBe(true);
      expect(showSolution(r.problemSolution)).toBe(item.correct_answer);
      expect(r.correct).toBe(item.label === "correct");
      if (item.label !== "correct") expect(r.finalAnswer && showSolution(r.finalAnswer)).toBe(item.student_answer);
    });
  }

  it("flags a line only where the recorded errors say (every error line is wrong or the final-answer move)", () => {
    for (const it of bench.items.filter((i) => i.label !== "correct")) {
      const r = checkSolution(it.problem, it.steps);
      const wrongLines = r.verdicts.filter((v) => v.verdict === "wrong").map((v) => v.line);
      expect(wrongLines, it.id).toEqual(it.errors.map((e) => e.line).sort((a, b) => a - b));
    }
  });
});
