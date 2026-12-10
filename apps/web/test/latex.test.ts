import { describe, expect, it } from "vitest";
import { toLatex, typedTokens } from "../lib/latex";

describe("[S-INK] transcription to LaTeX", () => {
  it.each([
    ["4x + 7 = 2x + 19", "4x + 7 = 2x + 19"],
    ["3(x - 4) = 2x + 5", "3(x - 4) = 2x + 5"],
    ["x = 26 / 2", "x = \\frac{26}{2}"],
    ["(x + 1)/2 = 5", "\\frac{x + 1}{2} = 5"],
    ["x/3 + 2 = 7", "\\frac{x}{3} + 2 = 7"],
    ["2 * 3 = x", "2 \\times 3 = x"],
    ["x = 12 : 2", "x = 12 \\div 2"],
  ])("[S-INK] %s", (text, latex) => expect(toLatex(text)).toBe(latex));
});

describe("[S-TYPED] typed math tokens", () => {
  it("[S-TYPED] italic x, true minus, operators spaced", () => {
    expect(typedTokens("2x - 3 = x/2")).toEqual([
      { t: "num", s: "2" }, { t: "var", s: "x" }, { t: "op", s: "−" }, { t: "num", s: "3" },
      { t: "op", s: "=" }, { t: "var", s: "x" }, { t: "op", s: "/" }, { t: "num", s: "2" },
    ]);
  });
});
