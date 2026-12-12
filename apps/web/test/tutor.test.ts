import { generateWrongSolutions } from "@mf/engine";
import { describe, expect, it } from "vitest";
import { markWorking } from "../lib/marks";
import { type TutorPlan, applyFix, choicesFor, effectiveLabel, fixFollows, fixFor, hintFor, planTutor, rewriteFrom } from "../lib/tutor";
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
    const cs = choicesFor(p, null);
    expect(cs.find((c) => c.right)!.text).toBe("4x + 3");
    for (const c of cs) expect(c.text).not.toMatch(/\//);
    expect(fixFor(p, null).line).toBe("4x + 3 = 11");
  });
  it("[S-GUIDED] a line with no x left is rewritten", () => {
    expect(plan("3x = 12", ["x = 4", "4 = 5"]).kind).toBe("rewrite");
  });
  it("[S-GUIDED] nothing crossed, no tutor", () => {
    expect(planTutor("2x = 12", ["x = 6"], null)).toBeNull();
  });
});

describe("[S-GUIDED] Fix it choices", () => {
  it("[S-GUIDED] four distinct choices with signs: the right term, the student's own, two distractors", () => {
    const p = termPlan("4x + 7 = 2x + 19", ["4x - 2x = 19 + 7"]);
    const cs = choicesFor(p, "transpose-sign");
    expect(cs).toHaveLength(4);
    expect(new Set(cs.map((c) => c.text)).size).toBe(4);
    expect(cs.filter((c) => c.right).map((c) => c.text)).toEqual(["− 7"]);
    expect(cs.map((c) => c.text)).toContain("+ 7");
    for (const c of cs) expect(c.text).toMatch(/^[+−] /);
  });
  it("[S-GUIDED] shuffles the same way every time for the same line", () => {
    const p = termPlan("4x + 7 = 2x + 19", ["4x - 2x = 19 + 7"]);
    expect(choicesFor(p, null)).toEqual(choicesFor(p, null));
  });
  it("[S-GUIDED] a solved line offers values of x", () => {
    const cs = choicesFor(termPlan("-3x = 15", ["x = 5"]), "neg-coef-sign");
    expect(cs.find((c) => c.right)!.text).toBe("−5");
    expect(cs.map((c) => c.text)).toContain("5");
    for (const c of cs) expect(c.text).not.toContain("x");
    expect(cs).toHaveLength(4);
  });
  it("[S-GUIDED] divide-some-terms: the undivided term, offered alongside its divided value", () => {
    const p = termPlan("4x + 12 = 28", ["x + 12 = 7"]);
    expect(effectiveLabel(p, "divide-some-terms")).toBe("divide-some-terms");
    const cs = choicesFor(p, "divide-some-terms");
    expect(cs.find((c) => c.right)!.text).toBe("+ 3");
    expect(cs.map((c) => c.text)).toEqual(expect.arrayContaining(["+ 3", "+ 12"]));
  });
  it("[S-GUIDED] combine-unlike offers whole sides and fixes the whole side", () => {
    const p = termPlan("2x + 3 + 2x = 15", ["7x = 15"]);
    const cs = choicesFor(p, "combine-unlike");
    expect(cs.find((c) => c.right)!.text).toBe("4x + 3");
    expect(cs.map((c) => c.text)).toContain("7x");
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
  it("[S-AUTOFIX] on 160 simulated wrong solutions, the right choice always makes the working follow", () => {
    const items = generateWrongSolutions({ seed: 11, perLabel: 20 }).items;
    let terms = 0;
    for (const it of items) {
      const p = plan(it.problem, it.steps);
      if (p.kind === "rewrite") continue;
      terms++;
      const label = it.label;
      const cs = choicesFor(p, label);
      expect(cs.filter((c) => c.right)).toHaveLength(1);
      expect(cs.length).toBeGreaterThanOrEqual(3);
      expect(new Set(cs.map((c) => c.text)).size).toBe(cs.length);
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
