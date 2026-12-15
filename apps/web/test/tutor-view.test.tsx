import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Tutor } from "../components/Tutor";
import { markWorking } from "../lib/marks";
import { planFor } from "../lib/tutor";

const noop = () => {};
const view = (problem: string, lines: string[], label: string | null | undefined) => {
  const m = markWorking(problem, lines);
  if (m.kind !== "marked") throw new Error("unreadable");
  const plan = planFor(problem, lines, m)!;
  return renderToStaticMarkup(<Tutor plan={plan} label={label} onFix={noop} onMove={noop} onRewrite={noop} onStep={noop} />);
};
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("[S-GUIDED] Tutor view", () => {
  it("[S-GUIDED] Find it: the crossed line as tappable tiles, = between the sides, no skip or reveal", () => {
    const html = view("4x + 7 = 2x + 19", ["4x - 2x = 19 + 7"], undefined);
    expect(text(html)).toContain("Tap the term that went wrong on the line marked ✕.");
    expect(html.match(/class="tut-tile"/g)).toHaveLength(6); // [4x] [−] [2x] = [19] [+] [7]
    expect(html).toContain('class="tut-eq"');
    expect(text(html)).not.toMatch(/skip|tell me|answer|don.t know/i);
  });
  it("[S-GUIDED] a solved line opens on Fix it: a box to type the number, Check disabled until something is typed, no choices", () => {
    const html = view("-3x = 12", ["x = 4"], "neg-coef-sign");
    expect(text(html)).toContain("What should x equal?");
    expect(html).toContain('class="tut-input"');
    expect(html).not.toContain('role="radio"');
    expect(html).toMatch(/<button class="btn primary" disabled="">Check<\/button>/);
  });
  it("[G-UNDO] a wrong-opposite row asks what undoes the term, and names no move", () => {
    const html = view("3x = 12", ["-3 -3", "x = 9"], undefined);
    const t = text(html).replace(/\s+/g, "");
    expect(t).toContain("Whatdoyoudotobothsidestoundo");
    expect(t).not.toMatch(/÷3|\/3/); // the answer is never on the page
    expect(html).toContain('class="tut-input"');
  });
  it("[S-GUIDED] no single term to blame: a rewrite with a both-sides hint", () => {
    const html = view("7x + 3 = 2x + 18", ["7x + 3 = 18"], "unclear");
    expect(text(html)).toContain("Rewrite this line");
    expect(text(html)).toContain("Check both sides against");
  });
});
