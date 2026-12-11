import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Tutor } from "../components/Tutor";
import { markWorking } from "../lib/marks";
import { planTutor } from "../lib/tutor";

const noop = () => {};
const view = (problem: string, lines: string[], label: string | null | undefined) => {
  const m = markWorking(problem, lines);
  if (m.kind !== "marked") throw new Error("unreadable");
  const plan = planTutor(problem, lines, m.firstMistake)!;
  return renderToStaticMarkup(<Tutor plan={plan} label={label} onFix={noop} onRewrite={noop} onStep={noop} />);
};
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("[S-GUIDED] Tutor view", () => {
  it("[S-GUIDED] Find it: the crossed line as tappable tiles, = between the sides, no skip or reveal", () => {
    const html = view("4x + 7 = 2x + 19", ["4x - 2x = 19 + 7"], undefined);
    expect(text(html)).toContain("Tap the term that went wrong on the line marked ✕.");
    expect(html.match(/class="tut-tile"/g)).toHaveLength(4);
    expect(html).toContain('class="tut-eq"');
    expect(text(html)).not.toMatch(/skip|tell me|answer|don.t know/i);
  });
  it("[S-GUIDED] a solved line opens on Fix it with values of x, Check disabled until a pick", () => {
    const html = view("-3x = 12", ["x = 4"], "neg-coef-sign");
    expect(text(html)).toContain("What should x equal?");
    expect(html.match(/role="radio"/g)).toHaveLength(4);
    expect(html).toMatch(/<button class="btn primary" disabled="">Check<\/button>/);
  });
  it("[S-GUIDED] a late classifier answer still shapes a solved line's choices before the first pick", () => {
    // Nothing picked yet, so the choices follow whichever label has arrived.
    const slip = text(view("-3x = 12", ["x = 4"], "arithmetic-slip")).replace(/ /g, "");
    const sign = text(view("-3x = 12", ["x = 4"], "neg-coef-sign")).replace(/ /g, "");
    expect(sign).toContain("−12"); // the multiplied-instead distractor (4 × 3)
    expect(slip).toContain("−3"); // one off
    expect(slip).not.toEqual(sign);
  });
  it("[S-GUIDED] no single term to blame: a rewrite with a both-sides hint", () => {
    const html = view("7x + 3 = 2x + 18", ["7x + 3 = 18"], "unclear");
    expect(text(html)).toContain("Rewrite this line");
    expect(text(html)).toContain("Check both sides against");
  });
});
