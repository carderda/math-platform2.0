import { generateWrongSolutions } from "@mf/engine";
import { describe, expect, it } from "vitest";
import { markWorking } from "../lib/marks";
import { type TutorPlan, applyFix, applyMove, effectiveLabel, fixFollows, fixFor, fixRight, hintFor, hintLabel, moveRight, planFor, planTutor, rewriteFrom, rightTile, tilesOf } from "../lib/tutor";
import { FIND_PROMPT, GENERIC, WORDING, fill, wordingFor } from "../lib/tutor-wording";

type TermPlan = Extract<TutorPlan, { kind: "term" }>;
const plan = (problem: string, lines: string[]): TutorPlan => {
  const m = markWorking(problem, lines);
  if (m.kind !== "marked") throw new Error("unreadable");
  const p = planTutor(problem, lines, m.firstMistake);
  if (!p) throw new Error("no plan");
  return p;
};
const termPlan = (problem: string, lines: string[]): TermPlan => {
  const p = plan(problem, lines);
  if (p.kind !== "term") throw new Error(`expected a term plan, got ${p.kind}`);
  return p;
};

describe("[S-GUIDED] planTutor: Find it", () => {
  it("[S-GUIDED] targets the term the student got wrong on the first crossed line", () => {
    const p = termPlan("4x + 7 = 2x + 19", ["4x - 2x = 19 + 7", "2x = 26", "x = 13"]);
    expect(p.line).toBe(1);
    expect(p.prev).toBe("4x + 7 = 2x + 19");
    expect(p.terms.map((t) => t.text)).toEqual(["4x", "- 2x", "19", "+ 7"]);
    expect(p.terms[p.target]!.text).toBe("+ 7");
    expect(p.skipFind).toBe(false);
  });
  it("[S-GUIDED] a later crossed line is judged against the line above it, not the problem", () => {
    const p = termPlan("4x + 7 = 2x + 19", ["4x - 2x = 19 - 7", "2x = 12", "x = 24"]);
    expect(p.line).toBe(3);
    expect(p.prev).toBe("2x = 12");
  });
  it("[S-GUIDED] skips Find it on a solved line x = c: there is only one term to tap", () => {
    expect(termPlan("-3x = 15", ["x = 5"]).skipFind).toBe(true);
  });
  it("[S-GUIDED] no single term to blame (a term dropped): the student rewrites the line", () => {
    const p = plan("7x + 3 = 2x + 18", ["7x + 3 = 18"]);
    expect(p.kind).toBe("rewrite");
    expect(rewriteFrom(["7x + 3 = 18", "7x = 15"], p)).toEqual(["7x + 3 = 18"]);
  });
  it("[S-GUIDED] a whole step gone wrong is rewritten, not patched by one term (8x = 12 must not become 8x = 32)", () => {
    expect(plan("5x + 2 = 3x + 10", ["8x = 12"]).kind).toBe("rewrite");
  });
  it("[S-GUIDED] a joined x-term offers whole sides even before the classifier answers", () => {
    const p = termPlan("4x + 3 = 11", ["7x = 11"]);
    expect(p.sideMode).toBe(true);
    expect(effectiveLabel(p, undefined)).toBe("combine-unlike");
    expect(fixRight(p, null, "4x + 3")).toBe(true);
    expect(fixRight(p, null, "7x")).toBe(false);
    expect(fixFor(p, null).line).toBe("4x + 3 = 11");
  });
  it("[S-GUIDED] a line with no x left is rewritten", () => {
    expect(plan("3x = 12", ["x = 4", "4 = 5"]).kind).toBe("rewrite");
  });
  it("[S-GUIDED] nothing crossed, no tutor", () => {
    expect(planTutor("2x = 12", ["x = 6"], null)).toBeNull();
  });
});

describe("[S-GUIDED] Fix it is typed, checked exactly", () => {
  it("[S-GUIDED] the right term in any equal form is right; the student's own term and others are not", () => {
    const p = termPlan("4x + 7 = 2x + 19", ["4x - 2x = 19 + 7"]);
    for (const t of ["-7", "− 7", " -7 "]) expect(fixRight(p, "transpose-sign", t), t).toBe(true);
    for (const t of ["+7", "7", "-7x", "", "abc", "- -"]) expect(fixRight(p, "transpose-sign", t), t).toBe(false);
  });
  it("[S-GUIDED] a solved line asks for the value of x", () => {
    const p = termPlan("-3x = 15", ["x = 5"]);
    expect(fixRight(p, "neg-coef-sign", "-5")).toBe(true);
    expect(fixRight(p, "neg-coef-sign", "5")).toBe(false);
    expect(fixRight(p, "neg-coef-sign", "-15/3")).toBe(true); // an equal form counts
  });
  it("[S-GUIDED] divide-some-terms: the divided term", () => {
    const p = termPlan("4x + 12 = 28", ["x + 12 = 7"]);
    expect(effectiveLabel(p, "divide-some-terms")).toBe("divide-some-terms");
    expect(fixRight(p, "divide-some-terms", "+3")).toBe(true);
    expect(fixRight(p, "divide-some-terms", "12")).toBe(false);
  });
  it("[S-GUIDED] combine-unlike asks for the whole side and fixes the whole side", () => {
    const p = termPlan("2x + 3 + 2x = 15", ["7x = 15"]);
    expect(fixRight(p, "combine-unlike", "4x + 3")).toBe(true);
    expect(fixRight(p, "combine-unlike", "3 + 4x")).toBe(true);
    expect(fixRight(p, "combine-unlike", "7x")).toBe(false);
    expect(fixFor(p, "combine-unlike").line).toBe("4x + 3 = 15");
  });
  it("[S-GUIDED] a label whose rule doesn't fit the line falls back to the generic wording", () => {
    const p = termPlan("4x + 7 = 2x + 19", ["4x - 2x = 19 + 7"]);
    expect(effectiveLabel(p, "divide-some-terms")).toBeNull();
    expect(effectiveLabel(p, undefined)).toBeNull();
    expect(hintFor(p, "divide-some-terms")).toBe(GENERIC.fixHint);
    expect(hintFor(p, "transpose-sign")).toBe(WORDING["transpose-sign"]!.fixHint);
  });
});

describe("[S-AUTOFIX] applyFix", () => {
  it("[S-AUTOFIX] replaces only the wrong term and erases every line below", () => {
    const lines = ["4x - 2x = 19 + 7", "2x = 26", "x = 13"];
    const p = termPlan("4x + 7 = 2x + 19", lines);
    const fixed = applyFix(lines, p, "transpose-sign");
    expect(fixed).toEqual(["4x - 2x = 19 - 7"]);
    expect(p.fixed.line.slice(p.fixed.start, p.fixed.end)).toBe("- 7");
  });
  it("[S-AUTOFIX] keeps the right lines above the crossed one", () => {
    const lines = ["4x - 2x = 19 - 7", "2x = 12", "x = 24"];
    expect(applyFix(lines, termPlan("4x + 7 = 2x + 19", lines), null)).toEqual(["4x - 2x = 19 - 7", "2x = 12", "x = 6"]);
  });
  it("[S-AUTOFIX] on 160 simulated wrong solutions, the right typed answer always makes the working follow", () => {
    const items = generateWrongSolutions({ seed: 11, perLabel: 20 }).items;
    let terms = 0;
    for (const it of items) {
      const p = plan(it.problem, it.steps);
      if (p.kind !== "term") continue;
      terms++;
      const label = it.label;
      // The student's own wrong term is never accepted.
      expect(fixRight(p, label, p.terms[p.target]!.text)).toBe(false);
      const f = fixFor(p, label);
      expect(f.line.slice(f.start, f.end).length).toBeGreaterThan(0);
      expect(fixFollows(it.problem, applyFix(it.steps, p, label))).toBe(true);
    }
    expect(terms).toBeGreaterThan(100);
  });
});

describe("[S-GUIDED] wording", () => {
  it("[S-GUIDED] every misconception and arithmetic-slip has wording; unknown labels use the generic set", () => {
    for (const id of ["transpose-sign", "one-side-only", "distribute-first", "minus-bracket", "combine-unlike", "divide-some-terms", "fraction-one-term", "neg-coef-sign", "wrong-inverse-op", "divide-wrong-way", "detached-minus", "equals-chain", "arithmetic-slip", "miscopied"])
      expect(WORDING[id]).toBeDefined();
    // [T-NOMATCH] no-match has no wording of its own: the student gets the generic set
    expect(wordingFor("no-match")).toBe(GENERIC);
    expect(wordingFor("unclear")).toBe(GENERIC);
    expect(wordingFor(null)).toBe(GENERIC);
    expect(FIND_PROMPT).toMatch(/^Tap/);
  });
  it("[S-GUIDED] no hint or prompt says 'just', 'simply' or 'easy', or ends in '!'", () => {
    for (const w of [GENERIC, ...Object.values(WORDING)])
      for (const s of Object.values(w)) {
        expect(s).not.toMatch(/\b(just|simply|easy)\b|!$/i);
        expect(s.split(/\s+/).length).toBeLessThanOrEqual(16);
      }
  });
  it("[S-GUIDED] fill keeps the line above and the term as maths", () => {
    expect(fill("Compare this line with {prev}. Look {side}.", { term: "+ 7", prev: "2x = 12", side: "right" })).toEqual([
      { text: "Compare this line with " },
      { math: "2x = 12" },
      { text: ". Look " },
      { text: "right" },
      { text: "." },
    ]);
  });
});

describe("[G-ROWREF] the tutor reads the row above", () => {
  const P = "4x - 1 = 8x - 9";
  const plan = (l: string[]) => {
    const m = markWorking(P, l);
    return planTutor(P, l, m.kind === "marked" ? m.firstMistake : null);
  };
  it("[G-ROWREF] blames the term that breaks the row's move, and the fix agrees with the row", () => {
    const p = plan(["-8x -8x", "-4x - 1 = -9", "+1 +1", "-5x = -8"]);
    expect(p).toMatchObject({ kind: "term" });
    if (p?.kind !== "term") return;
    expect(p.terms[p.target]!.text).toBe("-5x");
    expect(p.fixed.line).toBe("-4x = -8");
  });
  it("[G-ROWREF] a single wrong number after a row gets Find it, not a rewrite", () => {
    const p = plan(["-8x -8x", "-4x - 1 = 9"]);
    expect(p?.kind).toBe("term");
    if (p?.kind === "term") expect(p.terms[p.target]!.text).toBe("9");
  });
});

describe("[G-UNDO] a wrong-opposite row asks for the move", () => {
  const movePlan = (problem: string, lines: string[]) => {
    const m = markWorking(problem, lines);
    if (m.kind !== "marked") throw new Error("unreadable");
    const p = planFor(problem, lines, m);
    if (!p || p.kind !== "move") throw new Error(`not a move plan: ${p?.kind}`);
    return p;
  };
  it("[G-UNDO] −3 on 3x: the plan is for the row, aimed at 3x, and only ÷ 3 is right", () => {
    const p = movePlan("3x = 12", ["-3 -3", "x = 9"]);
    expect(p).toMatchObject({ line: 1, aimed: "3x", why: "inverse" });
    for (const t of ["÷3", "/3", "÷ 3 ÷ 3", "/ 3", "×(1/3)"]) expect(moveRight(p, t), t).toBe(true);
    for (const t of ["-3", "÷3 ×3", "÷-3", "x3", "3"]) expect(moveRight(p, t), t).toBe(false);
  });
  it("[G-UNDO] +8x on 8x: aimed at 8x, the move is −8x", () => {
    const p = movePlan("4x - 1 = 8x - 9", ["+8x +8x", "12x - 1 = 16x - 9"]);
    expect(p).toMatchObject({ aimed: "8x", why: "same-term" });
    expect(moveRight(p, "-8x")).toBe(true);
  });
  it("[G-UNDO] the right move rewrites the row and the line under it, and erases the rest", () => {
    const lines = ["-4 -4", "3x = 12", "-3 -3", "x = 9", "x = 9"];
    const p = movePlan("3x + 4 = 16", lines);
    expect(applyMove("3x + 4 = 16", lines, p)).toEqual(["-4 -4", "3x = 12", "÷3 ÷3", "x = 4"]);
  });
  it("[G-UNDO] a crossed equation above the row is handled first", () => {
    const m = markWorking("3x + 4 = 16", ["3x = 16", "-3 -3", "x = 13"]);
    if (m.kind !== "marked") throw new Error("unreadable");
    expect(planFor("3x + 4 = 16", ["3x = 16", "-3 -3", "x = 13"], m)?.kind).not.toBe("move");
  });
});

describe("[S-LABEL] a late label", () => {
  it("[S-LABEL] tailors the hint after a miss when it doesn't change the answer the prompt asked for", () => {
    const p = termPlan("12x - 20 = 4x - 44", ["12x + 4x = -44 + 20"]);
    expect(hintLabel(p, "transpose-sign", null)).toBe("transpose-sign");
  });
  it("[S-LABEL] keeps the prompt's label for the hint when the late label would change the answer (combine-unlike)", () => {
    const p = { ...termPlan("2x + 3 + 2x = 15", ["7x = 15"]), sideMode: false };
    expect(hintLabel(p, "combine-unlike", null)).toBeNull();
    expect(hintLabel(p, "combine-unlike", "combine-unlike")).toBe("combine-unlike");
  });
});

describe("[S-GUIDED] Find it tiles: each sign is a tile of its own", () => {
  it("[S-GUIDED] 6x − 5x = 8 + 3 shows [6x] [−] [5x] = [8] [+] [3]; the leading term gets no sign tile", () => {
    const p = termPlan("6x + 3 = 5x + 8", ["6x - 5x = 8 + 3", "x = 11"]);
    expect(tilesOf(p.terms).map((t) => t.text)).toEqual(["6x", "−", "5x", "8", "+", "3"]);
  });
  it("[S-GUIDED] a negative leading term on either side gets its sign tile", () => {
    const tiles = tilesOf(termPlan("12x - 20 = 4x - 44", ["12x + 4x = -44 + 20"]).terms);
    expect(tiles.map((t) => t.text)).toEqual(["12x", "+", "4x", "−", "44", "+", "20"]);
  });
  it("[S-GUIDED] a sign mistake: the sign tile is the right tap, not the number (Carson, 14 Dec 2026)", () => {
    const p = termPlan("6x + 3 = 5x + 8", ["6x - 5x = 8 + 3", "x = 11"]);
    const tiles = tilesOf(p.terms);
    expect(tiles[rightTile(p, tiles)]).toMatchObject({ part: "sign", text: "+" });
  });
  it("[S-GUIDED] a wrong number with the right sign: the number's own tile is the right tap", () => {
    const p = termPlan("2x + 3 = 11", ["2x = 11 - 2", "x = 4.5"]);
    const tiles = tilesOf(p.terms);
    expect(p.terms[p.target]!.text).toBe("- 2");
    expect(tiles[rightTile(p, tiles)]).toMatchObject({ part: "body", text: "2" });
  });
});
