import { describe, expect, it } from "vitest";
import { composeInk, inkToSvg } from "../src";

describe("composeInk [S-INK]", () => {
  it("is deterministic for a seed and differs across seeds", () => {
    const a = composeInk("3(x+4)=2x-5", { seed: 7 });
    const b = composeInk("3(x+4)=2x-5", { seed: 7 });
    const c = composeInk("3(x+4)=2x-5", { seed: 8 });
    expect(a).toEqual(b);
    expect(a.strokes).not.toEqual(c.strokes);
  });
  it("covers every character a worked solution uses", () => {
    const t = "0123456789x+-*/:=().";
    const line = composeInk(t, { seed: 1 });
    expect(line.spans.map((s) => s.ch).join("")).toBe(t);
  });
  it("maps typographic symbols and keeps unknown ones out of the ink", () => {
    const line = composeInk("2×3−1÷4", { seed: 1 });
    expect(line.spans.length).toBe(7);
    expect(composeInk("§", {}).strokes.length).toBe(0);
  });
  it("spans are ordered, non-overlapping, and inside the line box", () => {
    const line = composeInk("12x - 7 = 5", { seed: 3 });
    for (let i = 1; i < line.spans.length; i++) expect(line.spans[i]!.x0).toBeGreaterThan(line.spans[i - 1]!.x1);
    for (const s of line.strokes) for (const [x, y] of s) {
      expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(line.width);
      expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(line.height);
    }
  });
  it("renders svg with a highlight rect for a character range", () => {
    const line = composeInk("x+4=12", { seed: 1 });
    const svg = inkToSvg(line, { highlight: { from: 2, to: 3, fill: "#fecaca" } });
    expect(svg).toContain("<svg"); expect(svg).toContain("#fecaca");
  });
});
