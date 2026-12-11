import { MISCONCEPTION_IDS, checkSolution } from "@mf/engine";
import { describe, expect, it } from "vitest";
import { afterParam, pickProblem, problemForSeed } from "../lib/problems";

describe("[S-NEXT] problemForSeed", () => {
  it("[S-NEXT] is reproducible from its seed", () => {
    expect(problemForSeed(42)).toBe(problemForSeed(42));
  });
  it("[S-NEXT] after a misconception, repeating it on the new problem gives a wrong answer", () => {
    for (const label of MISCONCEPTION_IDS.filter((l) => l !== "equals-chain")) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const { text, repeated } = pickProblem(seed, label);
        expect(repeated, `${label} seed ${seed}`).not.toBeNull();
        const r = checkSolution(text, repeated!);
        expect(r.solved).toBe(true); // the repeated working reaches x = a number
        expect(r.correct).toBe(false); // ...and it is the wrong number
      }
    }
  });
  it("[S-NEXT] only misconception ids are carried to the next problem", () => {
    expect(afterParam("transpose-sign")).toBe("transpose-sign");
    expect(afterParam("arithmetic-slip")).toBeNull();
    expect(afterParam("<script>")).toBeNull();
    expect(afterParam(null)).toBeNull();
  });
});
