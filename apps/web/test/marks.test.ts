import { describe, expect, it } from "vitest";
import { markWorking } from "../lib/marks";

const P = "4x + 7 = 2x + 19";

describe("[S-SUBMIT] markWorking", () => {
  it("[S-SUBMIT] marks nothing when a line can't be read, and says which", () => {
    expect(markWorking(P, ["4x - 2x = 19 - 7", "2x = = 12", "x = 6"])).toEqual({ kind: "unreadable", lines: [2], noEquals: [], otherLetter: [] });
  });
  it("[S-SUBMIT] a line with no = sign is flagged as missing its =", () => {
    expect(markWorking(P, ["2x = 12", "x - 6"])).toEqual({ kind: "unreadable", lines: [2], noEquals: [2], otherLetter: [] });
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
    expect(markWorking(P, ["4x - 2x = 19 - 7", "2x = 26", "x = 26 / 2", "x = 13"])).toEqual({
      kind: "marked",
      marks: ["correct", "mistake", "follow", "follow"],
      firstMistake: 2,
      solved: false,
    });
  });
  it("[S-COLOURS] all correct and finished is SOLVED", () => {
    expect(markWorking(P, ["2x = 12", "x = 6"])).toEqual({ kind: "marked", marks: ["correct", "correct"], firstMistake: null, solved: true });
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
