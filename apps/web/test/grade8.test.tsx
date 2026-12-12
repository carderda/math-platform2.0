import { solveText } from "@mf/engine";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Tutor } from "../components/Tutor";
import { TypedMath } from "../components/TypedMath";
import { Working } from "../components/Working";
import { markWorking } from "../lib/marks";
import { pickProblem, problemForSeed } from "../lib/problems";
import { stateNote } from "../lib/step-wording";
import { fixRight, planFor } from "../lib/tutor";

const noop = () => {};
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const marked = (p: string, ls: string[]) => {
  const m = markWorking(p, ls);
  if (m.kind !== "marked") throw new Error("unreadable");
  return m;
};

describe("[G-NONE] on the student screen", () => {
  it("[G-NONE] stopped on 3 = 5: the dashed line asks what it tells you about x, NOT FINISHED, never SOLVED", () => {
    const P = "2x + 3 = 2x + 5", ls = ["-2x -2x", "3 = 5"];
    const row = (t: string, i: number) => ({ key: String(i), lhs: t, eq: "=", rhs: "" });
    const h = renderToStaticMarkup(<Working problem={row(P, -1)} rows={ls.map(row)} marking={markWorking(P, ls)} />);
    expect(h).toContain("data-ghost");
    expect(text(h)).toContain("What does this line tell you about x ?");
    expect(h).toContain("NOT FINISHED");
    expect(h).not.toContain("SOLVED");
    expect(stateNote(marked(P, ls), ls)).toContain("Write no solution or all x.");
  });
  it("[G-NONE] the answer line is written as words, not as maths symbols", () => {
    expect(renderToStaticMarkup(<TypedMath text="no solution" />)).toBe('<span class="typed words">no solution</span>');
    expect(renderToStaticMarkup(<TypedMath text="2x = 4" />)).toContain("tm-var");
  });
  it("[G-NONE] all x after 3 = 5: the tutor asks whether 3 = 5 is true, and names the rule, not the answer", () => {
    const P = "2x + 3 = 2x + 5", ls = ["-2x -2x", "3 = 5", "all x"];
    const plan = planFor(P, ls, marked(P, ls))!;
    expect(plan).toMatchObject({ kind: "rewrite", line: 3 });
    const t = text(renderToStaticMarkup(<Tutor plan={plan} label={undefined} onFix={noop} onMove={noop} onRewrite={noop} onStep={noop} />));
    expect(t.replace(/ /g, "")).toContain("3=5hasnoxleftinit.Isittrueorfalse?");
    expect(t).toContain("Never true, whatever x is: write no solution.");
  });
  it("[G-NONE] 3 = 7 for 3 = 5: Find it and Fix it on the one wrong number", () => {
    const P = "2x + 3 = 2x + 5", ls = ["-2x -2x", "3 = 7", "no solution"];
    const plan = planFor(P, ls, marked(P, ls))!;
    expect(plan.kind).toBe("term");
    if (plan.kind !== "term") return;
    expect(plan.terms[plan.target]!.text).toBe("7");
    expect(fixRight(plan, null, "5")).toBe(true);
    expect(fixRight(plan, null, "7")).toBe(false);
  });
});

describe("[G-MIX] the problem mix", () => {
  it("[G-MIX] about 1 in 8 fresh problems has no solution or every x, both kinds appear", () => {
    const kinds = Array.from({ length: 400 }, (_, i) => solveText(problemForSeed(i + 1)).kind);
    const special = kinds.filter((k) => k !== "unique").length;
    expect(special / kinds.length).toBeGreaterThan(0.08);
    expect(special / kinds.length).toBeLessThan(0.18);
    expect(kinds).toContain("none");
    expect(kinds).toContain("all");
  });
  it("[G-MIX] after a misconception the next problem always has one answer", () => {
    for (let s = 1; s <= 200; s++) expect(solveText(pickProblem(s, "transpose-sign").text).kind).toBe("unique");
  });
  it("[G-MIX] seeds used in links before keep their problem", () => {
    expect(problemForSeed(8)).toBe("4x - 1 = 8x - 9");
    expect(problemForSeed(17)).toBe("2 - (2x - 7) = 5");
    expect(problemForSeed(38)).toBe("x/2 + 3 = 10");
  });
});

describe("[G-GRADE8] Grade 8 (8.EE.C.7) problem mix", () => {
  it("[G-GRADE8] fresh problems cover rational coefficients, brackets, like terms and x on both sides", () => {
    const ps = Array.from({ length: 300 }, (_, i) => problemForSeed(i + 1));
    expect(ps.some((p) => /x\/\d|\)\/\d/.test(p))).toBe(true); // rational coefficients
    expect(ps.some((p) => /\d\(/.test(p))).toBe(true); // a bracket to expand
    expect(ps.some((p) => /-\s*\(/.test(p))).toBe(true); // a minus bracket
    expect(ps.some((p) => /x.*=.*x/.test(p))).toBe(true); // x on both sides
    expect(ps.some((p) => (p.split("=")[0]!.match(/x/g) ?? []).length >= 2)).toBe(true); // like terms to collect
  });
});
