/**
 * Crash smoke test and answer wordings (round 3 review): every kind of line the grader can see goes through marking,
 * the tutor plan and both screens, and must never throw. Lines are generated, plus the words and check lines a
 * student types at the end.
 */
import { conclusionOf } from "@mf/engine";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Case, validCases, wrongRowCases } from "../../../packages/engine/test/gen-working";
import { Tutor } from "../components/Tutor";
import { TypedMath } from "../components/TypedMath";
import { Working } from "../components/Working";
import { markWorking } from "../lib/marks";
import { planFor, whichRight } from "../lib/tutor";

const noop = () => {};
const row = (t: string, i: number) => ({ key: String(i), lhs: t, eq: "=", rhs: "" });

/** What a student might type last: answers in words, true/false verdicts, check lines, nonsense. */
const ENDINGS = [
  "no solution", "all x", "true", "false", "33 = 33 true", "5 = 9 false", "-2 = -2 false", "7 = 7", "x = 0", "0 = 0",
  "every number", "idk", "x", "= 5", "5 =", "x = x", "infinite", "none", "?", "x = 1/0",
];

function cases(): Case[] {
  const base = [...validCases(11, 60), ...wrongRowCases(12, 60)];
  const out: Case[] = [...base];
  base.slice(0, 40).forEach((c, i) => {
    const e = ENDINGS[i % ENDINGS.length]!;
    out.push({ name: `${c.name} + "${e}"`, problem: c.problem, lines: [...c.lines, e] });
    out.push({ name: `${c.name} cut + "${e}"`, problem: c.problem, lines: [...c.lines.slice(0, 2), e] });
  });
  for (const p of ["2x + 3 = 2x + 5", "7x - 8 + 4x = 11x - 8"])
    for (const e of ENDINGS) out.push({ name: `special + "${e}"`, problem: p, lines: [p.includes("11x") ? "-11x -11x" : "-2x -2x", p.includes("11x") ? "-8 = -8" : "3 = 5", e] });
  return out;
}

describe("[S-SUBMIT] nothing a student types crashes the screen", () => {
  it("[S-SUBMIT] marking, the tutor plan, the working and the tutor render for every generated working", () => {
    const fails: string[] = [];
    for (const c of cases()) {
      try {
        const m = markWorking(c.problem, c.lines);
        renderToStaticMarkup(<Working problem={row(c.problem, -1)} rows={c.lines.map(row)} marking={m} />);
        if (m.kind === "marked") {
          const plan = planFor(c.problem, c.lines, m);
          if (plan) renderToStaticMarkup(<Tutor plan={plan} label={undefined} onFix={noop} onMove={noop} onRewrite={noop} onStep={noop} />);
        }
      } catch (e) {
        fails.push(`${c.problem} | ${c.lines.join(" | ")} -> ${(e as Error).message}`);
      }
    }
    expect(fails.length, `${fails.length} crashed, first:\n${fails.slice(0, 5).join("\n")}`).toBe(0);
  });
});

/** How Grade 8 students write the two special answers (round 3 UX and teacher reviews). */
const ALL = [
  "all x", "all real numbers", "all numbers", "every number", "everything", "any number", "any", "all", "infinite",
  "infinitely many", "infinite solutions", "always true", "x can be anything", "x can be any number", "all values of x work",
  "x is all real numbers", "identity", "every x",
];
const NONE = [
  "no solution", "no solutions", "none", "nothing", "never", "no number", "no x", "none of them", "x has no solution",
  "no solutions exist", "no real solution", "empty set", "∅", "never true",
];
// G-NONE rev 3 (Carson, 12 Dec 2026): a bare true or false is not a solution.
const NEITHER = ["0", "x = 0", "x", "idk", "yes", "5", "some", "x = 5", "true", "false", "True.", "not true"];

describe("[G-NONE] answers in words, one reader for the last line and the tutor", () => {
  it.each(ALL)("[G-NONE] %s means every x", (w) => {
    expect(conclusionOf(w)).toBe("all");
    expect(whichRight("-8 = -8", w)).toBe(true);
  });
  it.each(NONE)("[G-NONE] %s means no solution", (w) => {
    expect(conclusionOf(w)).toBe("none");
    expect(whichRight("5 = 9", w)).toBe(true);
  });
  it.each(NEITHER)("[G-NONE] %s is neither", (w) => {
    expect(conclusionOf(w)).toBeNull();
    expect(whichRight("-8 = -8", w)).toBe(false);
  });
});

describe("[G-NONE] rev 3: a true or false numbers line after the answer", () => {
  it("[G-NONE] 33 = 33 true after x = 5 is a check line, and the work is solved", async () => {
    const { gradeSteps } = await import("@mf/engine");
    const g = gradeSteps("6x + 3 = 5x + 8", ["-5x -5x", "x + 3 = 8", "-3 -3", "x = 5", "33 = 33 true"]);
    expect(g.steps[4]).toMatchObject({ kind: "eq", verdict: "ok", check: true });
    expect(g.correct).toBe(true);
  });
});

describe("[G-UNFINISHED] rev 4: the note after a fix", () => {
  it("[G-UNFINISHED] says submit when the fix left an answer last, carry on otherwise", async () => {
    const { fixedNote, whyUnreadable } = await import("../lib/marks");
    expect(fixedNote(["-5x -5x", "x + 3 = 8", "-3 -3", "x = 5"])).toBe("Fixed. Submit when you're ready.");
    expect(fixedNote(["-11x -11x", "-8 = -8", "all x"])).toBe("Fixed. Submit when you're ready.");
    expect(fixedNote(["-5x -5x", "x + 3 = 8"])).toBe("Fixed. Carry on from here.");
    expect(whyUnreadable("false")).toBe("true or false is not an answer: which values of x work?");
  });
});

describe("[S-TYPED] words after the maths keep their space", () => {
  it("[S-TYPED] 33 true shows as 33 then the word true, never 33true", () => {
    const h = renderToStaticMarkup(<TypedMath text="33 true" />);
    expect(h).toContain('<span class="typed words">true</span>');
    expect(h.replace(/<[^>]+>/g, "")).toBe("33 true");
    expect(renderToStaticMarkup(<TypedMath text="5(5) + 8 true" />).replace(/<[^>]+>/g, "")).toMatch(/8 true$/);
    expect(renderToStaticMarkup(<TypedMath text="3x + 5" />)).not.toContain("words");
  });
});
