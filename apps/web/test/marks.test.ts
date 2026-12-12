import { describe, expect, it } from "vitest";
import { markWorking } from "../lib/marks";

const P = "4x + 7 = 2x + 19";

describe("[S-SUBMIT] markWorking", () => {
  it("[S-SUBMIT] marks nothing when a line can't be read, and says which", () => {
    expect(markWorking(P, ["4x - 2x = 19 - 7", "2x = = 12", "x = 6"])).toEqual({ kind: "unreadable", lines: [2], noEquals: [], otherLetter: [], why: [null, "can’t read this line", null] });
  });
  it("[S-SUBMIT] a line with no = sign is flagged as missing its =", () => {
    expect(markWorking(P, ["2x = 12", "x - 6"])).toEqual({ kind: "unreadable", lines: [2], noEquals: [2], otherLetter: [], why: [null, "this line needs an = sign"] });
  });
  it("[S-SUBMIT] a line using a letter other than x is flagged as such", () => {
    expect(markWorking(P, ["2y = 12"])).toMatchObject({ kind: "unreadable", lines: [1], otherLetter: [1] });
  });
  it("[S-SUBMIT] ignores blank lines", () => {
    const m = markWorking(P, ["4x - 2x = 19 - 7", "  ", "2x = 12", "x = 6"]);
    expect(m.kind === "marked" && m.marks).toEqual(["correct", "correct", "correct"]);
  });
});

describe("[S-COLOURS] verdict per line", () => {
  it("[S-COLOURS] mistake, then follow-through lines", () => {
    expect(markWorking(P, ["4x - 2x = 19 - 7", "2x = 26", "x = 26 / 2", "x = 13"])).toMatchObject({
      kind: "marked",
      marks: ["correct", "mistake", "follow", "follow"],
      firstMistake: 2,
      solved: false,
    });
  });
  it("[S-COLOURS] all correct and finished is SOLVED", () => {
    expect(markWorking(P, ["-2x -2x", "2x + 7 = 19", "-7 -7", "2x = 12", "÷2 ÷2", "x = 6"])).toMatchObject({
      kind: "marked",
      marks: ["op-ok", "correct", "op-ok", "correct", "op-ok", "correct"],
      firstMistake: null,
      solved: true,
      state: "solved",
    });
  });
  it("[S-COLOURS] all correct but not finished is not SOLVED", () => {
    expect(markWorking(P, ["4x - 2x = 19 - 7", "2x = 12"])).toMatchObject({ marks: ["correct", "correct"], solved: false });
  });
  it("[S-COLOURS] a right value reached by a step that doesn't follow is a mistake", () => {
    expect(markWorking(P, ["2x = 26", "x = 6"])).toMatchObject({ marks: ["mistake", "mistake"], firstMistake: 1, solved: false });
  });
  it("[S-COLOURS] a later independent mistake is also a mistake; the first is still the first", () => {
    expect(markWorking(P, ["2x = 26", "x = 24"])).toMatchObject({ marks: ["mistake", "mistake"], firstMistake: 1 });
  });
});

describe("[G-OPS] both-sides rows in the marking", () => {
  it("[G-OPS] a row is not unreadable; a bare expression still needs its =", () => {
    expect(markWorking(P, ["-2x -2x"]).kind).toBe("marked");
    expect(markWorking(P, ["+1 +1 +1"])).toMatchObject({ kind: "unreadable", lines: [1], noEquals: [] });
  });
  it("[G-ONESIDE] rows get their own marks", () => {
    expect(markWorking(P, ["-2x"])).toMatchObject({ marks: ["op-one-side"], state: "op-problem" });
    expect(markWorking(P, ["-2x -7"])).toMatchObject({ marks: ["op-mismatch"] });
    expect(markWorking(P, ["÷0 ÷0"])).toMatchObject({ marks: ["op-invalid"] });
  });
  it("[G-MOVE] a move with no row is right but has a gap, and is not solved", () => {
    expect(markWorking(P, ["2x = 12", "x = 6"])).toMatchObject({ marks: ["correct", "correct"], gaps: [true, true], solved: false, state: "gaps" });
  });
  it("[G-EXTRA] an extra move is marked EXTRA MOVE; [G-WRONGOP] a wrong-way row is crossed", () => {
    expect(markWorking("2x + 4 = 10", ["+3 +3", "2x + 7 = 13"])).toMatchObject({ marks: ["op-extra", "correct"] });
    expect(markWorking("3x = 24", ["-3 -3", "x = 21"])).toMatchObject({ marks: ["op-wrong-op", "follow"], wrongRows: [{ aimed: "3x", why: "inverse", undo: "÷ 3" }, null], firstMistake: null, firstCrossed: 1 });
  });
  it("[G-UNFINISHED] simplify and not finished", () => {
    expect(markWorking("4x = 8", ["÷4 ÷4", "x = 8/4"])).toMatchObject({ state: "simplify", solved: false });
    expect(markWorking(P, ["-2x -2x", "2x + 7 = 19"])).toMatchObject({ state: "unfinished", solved: false });
  });
  it("[G-TIP] the quicker-way note comes with SOLVED only", () => {
    const m = markWorking(P, ["-2x -2x", "4x - 2x + 7 = 19", "2x + 7 = 19", "-7 -7", "2x = 12", "÷2 ÷2", "x = 6"]);
    expect(m).toMatchObject({ solved: true, tip: { kind: "collect", terms: "4x - 2x" } });
  });
});
