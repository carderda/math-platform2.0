import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { checkSolution } from "@mf/engine";
import Home from "../app/page";
import { parseInput } from "../lib/classify-server";
import { MAX_LINE_CHARS } from "../lib/limits";
import { movePrompt } from "../lib/tutor-wording";
import { planFor } from "../lib/tutor";
import { opRow } from "../components/OpRow";
import { Working } from "../components/Working";
import { canSubmitAfter, markWorking, whyUnreadable } from "../lib/marks";
import { makeRoster, makeWorksheet, withRows } from "../lib/sim-class";

const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const row = (t: string, i: number) => ({ key: String(i), lhs: t, eq: "=", rhs: "" });

describe("[S-WHY] why a line can't be read", () => {
  it("[S-WHY] says what to change, in plain words", () => {
    expect(whyUnreadable("divide by 4")).toBe("write the move as symbols, e.g. ÷4 ÷4");
    expect(whyUnreadable("subtract 3 from both sides")).toBe("write the move as symbols, e.g. ÷4 ÷4");
    expect(whyUnreadable("x = two")).toBe("write numbers as digits");
    expect(whyUnreadable("check: 4(2) - 1 = 8(2) - 9")).toBe("leave out the word check: write just the equation");
    expect(whyUnreadable("x2 x2")).toBe("use × or * for times, e.g. ×2 ×2");
    expect(whyUnreadable("no soluton")).toBe("write no solution or all x");
    expect(whyUnreadable("2y = 12")).toBe("use x for the unknown");
    expect(whyUnreadable("x - 6")).toBe("this line needs an = sign");
  });
  it("[S-WHY] the page shows the reason beside the line", () => {
    const h = renderToStaticMarkup(<Working problem={row("2x = 12", -1)} rows={["divide by 2"].map(row)} marking={markWorking("2x = 12", ["divide by 2"])} />);
    expect(h).toContain("write the move as symbols");
    expect(h).not.toContain("use x for the unknown");
  });
});

describe("[S-KEYS] marked lines are tab stops that read their verdict", () => {
  it("[S-KEYS] each marked line has tabindex 0 and a screen-reader verdict", () => {
    const P = "4x - 1 = 8x - 9", ls = ["-8x -8x", "4x - 1 = -9"];
    const h = renderToStaticMarkup(<Working problem={row(P, -1)} rows={ls.map(row)} marking={markWorking(P, ls)} />);
    expect((h.match(/tabindex="0"/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(h).toContain('<span class="sr-only">, mistake</span>');
  });
});

describe("[G-KEEP] keep going, gaps, rows under an unreadable line", () => {
  it("[G-KEEP] ×2×2 under a line that can't be read is still two parts", () => {
    const r = opRow("o", "x/2 = seven", "×2×2");
    const h = renderToStaticMarkup(<Working problem={row("x/2 = 7", -1)} rows={[r]} marking={null} />);
    expect(text(h).trim()).toMatch(/×\s*2 = ×\s*2/);
  });
});

describe("[T-ROWS] simulated students write their rows", () => {
  it("[T-ROWS] each move gets its row; the slip gets none and is still the first wrong line", () => {
    expect(withRows("4x - 1 = 8x - 9", ["-4x - 1 = -9", "-4x = -8", "x = 2"], null).lines).toEqual(["−8x −8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷ (−4) ÷ (−4)", "x = 2"]);
    const w = withRows("4x - 1 = 8x - 9", ["-4x - 1 = -9", "-4x = -10", "x = 2.5"], 2);
    expect(w.lines[w.bugLine! - 1]).toBe("-4x = -10");
    expect(w.lines[w.bugLine! - 2]).toBe("-4x - 1 = -9"); // the previous line is still an equation
  });
  it("[T-ROWS] the whole simulated class: every correct run reads as solved with no gap, every slip where it was", () => {
    const ws = makeWorksheet();
    for (const [q, lines] of ws.correct.entries()) {
      expect(markWorking(ws.problems[q]!, lines)).toMatchObject({ kind: "marked", solved: true });
      expect(lines.some((l) => !l.includes("="))).toBe(true);
    }
    for (const p of makeRoster(ws))
      for (const [q, plan] of p.plans.entries()) if (plan.bugLine !== null) expect(checkSolution(ws.problems[q]!, plan.lines).firstWrongLine).toBe(plan.bugLine);
  });
});

describe("[R-NAV] getting around", () => {
  it("[R-NAV] the home page links to the student, the simulated list and the teacher view", () => {
    const h = renderToStaticMarkup(<Home />);
    for (const href of ['href="/student"', 'href="/sim"', 'href="/teacher"']) expect(h).toContain(href);
  });
});

describe("[G-UNFINISHED] Submit waits for the answer", () => {
  it("[G-UNFINISHED] rev 2: only an answer, or a line that can't be read, lets the student submit", () => {
    for (const l of ["x = 2", "-8 = x", "x = 8/4", "no solution", "all x", "x = two", "divide by 4"]) expect(canSubmitAfter([l]), l).toBe(true);
    for (const l of ["-4x - 1 = -9", "2x = 4", "-x = 3", "5 = 9", "÷-4 ÷-4", "-8x -8x", "", undefined]) expect(canSubmitAfter([l]), String(l)).toBe(false);
  });
});

describe("[G-UNFINISHED] rev 3: a check after the answer", () => {
  it("[G-UNFINISHED] a check line can be submitted after an answer, not on its own", () => {
    expect(canSubmitAfter(["-5x -5x", "x + 3 = 8", "-3 -3", "x = 5", "6(5) + 3 = 5(5) + 8"])).toBe(true);
    expect(canSubmitAfter(["6(5) + 3 = 5(5) + 8"])).toBe(false);
  });
});

describe("[S-LONG] a line is never cut short", () => {
  it("[S-LONG] the reviewer's 35-character line fits, and the API takes any line the field does", () => {
    const line = "12x - 4 - 2x + 4 = 2x + 26 - 2x + 4";
    expect(line.length).toBeLessThanOrEqual(MAX_LINE_CHARS);
    expect(parseInput({ problem: "12x - 4 = 2x + 26", lines: ["x".repeat(MAX_LINE_CHARS)] })).not.toBeNull();
    expect(parseInput({ problem: "12x - 4 = 2x + 26", lines: ["x".repeat(MAX_LINE_CHARS + 1)] })).toBeNull();
  });
});

describe("[G-ROW] the tutor asks for the move a wrong row should have been", () => {
  const plain = (segs: { text?: string; math?: string }[]) => segs.map((s) => s.text ?? s.math).join("");
  it("[G-ROW] ÷3 to undo +3: the tutor asks how to cancel +3, and only −3 is right", () => {
    const P = "6x + 3 = 5x + 8", ls = ["-5x -5x", "x + 3 = 8", "÷3 ÷3", "x = 5"];
    const m = markWorking(P, ls);
    const plan = m.kind === "marked" ? planFor(P, ls, m) : null;
    expect(plan).toMatchObject({ kind: "move", line: 3, undo: "−3" });
    expect(plain(movePrompt((plan as { aimed: string }).aimed, "number", "÷3 ÷3"))).toBe("+3 is on the x side. What do you do to both sides to cancel +3?");
  });
});

describe("[G-NONE] rev 2: x = 0 under −8 = −8", () => {
  it("[G-NONE] the tutor asks true or false (a rewrite), never for a number", () => {
    const P = "7x - 8 + 4x = 11x - 8", ls = ["11x - 8 = 11x - 8", "-11x -11x", "-8 = -8", "x = 0"];
    const m = markWorking(P, ls);
    expect(m.kind === "marked" ? planFor(P, ls, m) : null).toMatchObject({ kind: "rewrite", line: 4 });
  });
});
