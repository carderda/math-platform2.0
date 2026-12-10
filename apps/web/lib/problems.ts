import { FAMILIES, makeProblem, makeRng, renderEq } from "@mf/engine";

/** A fresh problem from the M1 generator (generator-first, SPEC section 5), reproducible from its seed. */
export function problemForSeed(seed: number): string {
  const rng = makeRng(seed);
  for (let tries = 0; tries < 200; tries++) {
    const family = FAMILIES[Math.floor(rng.next() * FAMILIES.length)]!;
    const got = makeProblem(family, rng);
    if (got) return renderEq(got.problem.eq);
  }
  return "4x + 7 = 2x + 19";
}
