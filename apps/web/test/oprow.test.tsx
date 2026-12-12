import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { opRow } from "../components/OpRow";
import { Working } from "../components/Working";
import { markWorking } from "../lib/marks";

const P = "4x - 1 = 8x - 9";
const html = (above: string, text: string) => {
  const r = opRow("o", above, text);
  return renderToStaticMarkup(<Working problem={{ key: "p", lhs: "", eq: "=", rhs: "" }} rows={[r]} marking={null} />);
};
/** The text of the invisible term each part is anchored on (the part is centred on it by CSS). */
const anchors = (h: string) => [...h.matchAll(/class="op-anchor">(.*?)<span class="op-part"/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));

describe("[G-ALIGN] each part is anchored on the term it acts on", () => {
  // The pixel check (every part centred within 1px, one = column) runs headless against the app; see the PR.
  it("[G-ALIGN] x-terms on x-terms, numbers on numbers, × and ÷ on the whole side", () => {
    expect(anchors(html(P, "-8x -8x"))).toEqual(["4x", "8x"]);
    expect(anchors(html("-4x - 1 = -9", "+1 +1"))).toEqual(["−1", "−9"]);
    expect(anchors(html("-4x = -8", "÷-4 ÷-4"))).toEqual(["−4x", "−8"]);
  });
  it("[G-ALIGN] a part with nothing to match sits past the end of its side, outside the column", () => {
    const h = html("-4x - 1 = -9", "+4x +4x");
    expect(anchors(h)).toEqual(["−4x"]);
    expect(h).toContain('class="op-part op-out-rhs"');
  });
  it("[G-ALIGN] the row lays out the equation above in the same three cells, so = shares the column", () => {
    const h = html(P, "-8x -8x");
    expect(h).toMatch(/class="eqn opline"/);
    expect(h.match(/class="op-side"/g)!.length).toBeGreaterThanOrEqual(3);
  });
});

describe("[G-UNFINISHED] the next line, not written yet", () => {
  it("[G-UNFINISHED] a dashed x = ? line with NOT FINISHED or SIMPLIFY, never SOLVED", () => {
    const row = (t: string, i: number) => ({ key: String(i), lhs: t, eq: "=", rhs: "" });
    const half = ["-8x -8x", "-4x - 1 = -9"];
    const h = renderToStaticMarkup(<Working problem={row(P, -1)} rows={half.map(row)} marking={markWorking(P, half)} />);
    expect(h).toContain("data-ghost");
    expect(h).toContain("NOT FINISHED");
    expect(h).not.toContain("SOLVED");
  });
});

describe("[G-MOVE] the gap", () => {
  it("[G-MOVE] one skipped move asks what was done; several ask for the missing steps", () => {
    const row = (t: string, i: number) => ({ key: String(i), lhs: t, eq: "=", rhs: "" });
    const one = renderToStaticMarkup(<Working problem={row(P, -1)} rows={["-4x - 1 = -9"].map(row)} marking={markWorking(P, ["-4x - 1 = -9"])} />);
    expect(one).toContain("WHAT DID YOU DO TO BOTH SIDES?");
    const all = renderToStaticMarkup(<Working problem={row(P, -1)} rows={["x = 2"].map(row)} marking={markWorking(P, ["x = 2"])} />);
    expect(all).toContain("MISSING STEPS");
  });
});

describe("[G-ONESIDE] a right both-sides row has no mark", () => {
  it("[G-ONESIDE] no tick on a right row; a ✕ on a wrong one; [G-EXTRA] EXTRA MOVE without a tick", () => {
    const row = (t: string, i: number) => ({ key: String(i), lhs: t, eq: "=", rhs: "" });
    const draw = (p: string, ls: string[]) => renderToStaticMarkup(<Working problem={row(p, -1)} rows={ls.map(row)} marking={markWorking(p, ls)} />);
    const ok = draw(P, ["-8x -8x", "-4x - 1 = -9"]);
    expect(ok).not.toContain("both-sides step right");
    expect(ok).not.toContain("mark small");
    // A wrong row and the line under it: one box round both, one plain ✕, no label, no STEP/RESULT (Carson, 11 Dec).
    const opRow = (t: string, i: number) => ({ ...row(t, i), op: !t.includes("=") });
    const grouped = renderToStaticMarkup(<Working problem={row("3x = 24", -1)} rows={["-3 -3", "x = 21"].map(opRow)} marking={markWorking("3x = 24", ["-3 -3", "x = 21"])} />);
    expect(grouped.match(/class="opgroup"/g)).toHaveLength(1);
    expect(grouped.match(/aria-label="mistake"/g)).toHaveLength(1);
    expect(grouped).not.toContain("WRONG OPPOSITE");
    expect(grouped).not.toContain("STEP");
    const oneSide = renderToStaticMarkup(<Working problem={row(P, -1)} rows={["-8x", "4x - 1 = -9"].map(opRow)} marking={markWorking(P, ["-8x", "4x - 1 = -9"])} />);
    expect(oneSide).toContain('class="opgroup"');
    const extra = draw("2x + 4 = 10", ["+3 +3", "2x + 7 = 13"]);
    expect(extra).toContain("EXTRA MOVE");
    expect(extra).not.toContain("both-sides step right");
  });
});

describe("[G-OPS] a row under an unreadable line", () => {
  it("[G-OPS] is shown as plain text instead of crashing the page", () => {
    const r = opRow("k", "4x - 1 = 8x -", "+1 +1");
    expect(r.op).toBe(true);
    expect(() => renderToStaticMarkup(<>{r.lhs}{r.eq}{r.rhs}</>)).not.toThrow();
  });
});
