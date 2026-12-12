import { type Bug, FAMILIES, MISCONCEPTION_IDS, checkSolution, makeProblem, makeRng, renderEq, simulateWrong } from "@mf/engine";

const isMisconception = (s: string | null | undefined): s is Bug => !!s && (MISCONCEPTION_IDS as readonly string[]).includes(s);

/**
 * A fresh problem from the M1 generator (generator-first, SPEC section 5), reproducible from its seed.
 * With `after` (the misconception the student just fixed), it picks a problem where repeating that
 * misconception gives a different answer, so the student can't get it right by doing the same thing (S-NEXT).
 */
// @spec S-NEXT
export function problemForSeed(seed: number, after?: string | null): string {
  return pickProblem(seed, after).text;
}

/** The pick, with the working a student repeating `after` would write on it (null when there is no `after`). */
export function pickProblem(seed: number, after?: string | null): { text: string; repeated: string[] | null } {
  const rng = makeRng(seed);
  // equals-chain depends on how the line is written, not on the problem, so any fresh problem will do.
  const target = isMisconception(after) && after !== "equals-chain" ? after : null;
  for (let tries = 0; tries < 400; tries++) {
    const family = FAMILIES[Math.floor(rng.next() * FAMILIES.length)]!;
    const got = makeProblem(family, rng);
    if (!got) continue;
    const text = renderEq(got.problem.eq);
    if (!target) return { text, repeated: null };
    const run = simulateWrong(got.problem, target, makeRng(seed * 31 + tries));
    if (run && run.bugLine !== null && !checkSolution(text, run.lines).correct) return { text, repeated: run.lines };
  }
  return { text: "4x + 7 = 2x + 19", repeated: null };
}

/** The query value for `after`: only a misconception id survives the round trip. */
export const afterParam = (label: string | null | undefined): string | null => (isMisconception(label) ? label : null);
