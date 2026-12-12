import { describe, expect, it } from "vitest";
import {
  expectedBefore, Q, gradeSteps, inferOpRow, inferOpRows, movesLeft, parseEquation, parseOpRow } from "../src";

const P = "4x - 1 = 8x - 9";
const kinds = (lines: string[]) => gradeSteps(P, lines).steps.map((s) => (s.kind === "eq" ? `${s.verdict}${s.gap ? "+gap" : ""}` : s.kind === "op" ? `op:${s.verdict}${s.extra ? "+extra" : ""}` : "unclear"));

describe("both-sides rows [G-OPS]", () => {
  it("reads two parts, with or without spaces, and keeps what was written", () => {
    const r = parseOpRow("-8x  -8x")!;
    expect(r.left?.text).toBe("-8x");
    expect(r.right?.text).toBe("-8x");
    expect(r.left?.kind).toBe("-");
    expect(r.left?.amount.a.eq(Q.of(8))).toBe(true);
    expect(parseOpRow("+1 +1")!.right?.amount.b.eq(Q.ONE)).toBe(true);
    expect(parseOpRow("÷ -4 ÷ -4")!.left?.amount.b.eq(Q.of(-4))).toBe(true);
    expect(parseOpRow("−8x−8x")!.right?.text).toBe("−8x");
    expect(parseOpRow("×(-2) ×(-2)")!.left?.amount.b.eq(Q.of(-2))).toBe(true);
    expect(parseOpRow("/3 /3")!.left?.kind).toBe("/");
  });

  it("a lone part is a row with one side", () => {
    expect(parseOpRow("-8x")).toMatchObject({ left: { text: "-8x" }, right: null });
  });

  it("is not a row: equations, bare expressions, three parts, × by an x-term", () => {
    expect(parseOpRow("2x = 4")).toBeNull();
    expect(parseOpRow("x - 6")).toBeNull();
    expect(parseOpRow("+1 +1 +1")).toBeNull();
    expect(parseOpRow("×x ×x")).toBeNull();
    expect(parseOpRow("")).toBeNull();
  });

  it("is read between the lines of a working", () => {
    expect(kinds(["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = 2"])).toEqual(["op:ok", "ok", "op:ok", "ok", "op:ok", "ok"]);
    expect(gradeSteps(P, ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = 2"]).state).toBe("solved");
  });

  it("infers the row a correct move would need (for simulated students)", () => {
    expect(inferOpRow(parseEquation(P), parseEquation("-4x - 1 = -9"))).toBe("−8x −8x");
    expect(inferOpRow(parseEquation("-4x - 1 = -9"), parseEquation("-4x = -8"))).toBe("+1 +1");
    expect(inferOpRow(parseEquation("-4x = -8"), parseEquation("x = 2"))).toBe("÷ (−4) ÷ (−4)");
    expect(inferOpRow(parseEquation("x/3 = 2"), parseEquation("x = 6"))).toBe("× 3 × 3");
    expect(inferOpRow(parseEquation(P), parseEquation("4x - 8x - 1 = -9"))).toBe("−8x −8x");
    expect(inferOpRow(parseEquation("2x + 2x = 4"), parseEquation("4x = 4"))).toBeNull(); // collecting: no row
    expect(inferOpRows(parseEquation("4x + 7 = 2x + 19"), parseEquation("4x - 2x = 19 - 7"))).toEqual(["−2x −2x", "−7 −7"]);
    expect(inferOpRows(parseEquation("2x + 2x = 4"), parseEquation("4x = 4"))).toEqual([]);
  });

  it("two inferred rows before a line that moved two terms leave no gap", () => {
    expect(gradeSteps("4x + 7 = 2x + 19", ["−2x −2x", "−7 −7", "4x - 2x = 19 - 7"]).steps[2]).toMatchObject({ verdict: "ok", gap: false });
  });
});

describe("every move shown [G-MOVE]", () => {
  it("a move with no row above it is right but leaves a gap", () => {
    expect(kinds(["-4x - 1 = -9", "+1 +1", "-4x = -8"])).toEqual(["ok+gap", "op:ok", "ok"]);
    const g = gradeSteps(P, ["-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = 2"]);
    expect(g.state).toBe("gaps");
    expect(g.firstMistake).toBeNull();
  });

  it("answer only leaves a gap, and says how many moves it skipped", () => {
    expect(kinds(["x = 2"])).toEqual(["ok+gap"]);
    expect(gradeSteps(P, ["x = 2"]).steps[0]).toMatchObject({ skipped: 3 });
    expect(gradeSteps(P, ["-4x - 1 = -9"]).steps[0]).toMatchObject({ skipped: 1 });
    expect(gradeSteps(P, ["x = 2"]).state).toBe("gaps");
  });

  it("collecting, reordering and swapping sides need no row", () => {
    expect(kinds(["-8x -8x", "4x - 8x - 1 = -9", "-4x - 1 = -9", "-9 = -4x - 1"])).toEqual(["op:ok", "ok", "ok", "ok"]);
  });

  it("a row followed by a different move leaves a gap", () => {
    expect(kinds(["-8x -8x", "-4x = -8"])).toEqual(["op:ok", "ok+gap"]);
  });

  it("two rows then the line is fine", () => {
    expect(kinds(["-8x -8x", "+1 +1", "-4x = -8"])).toEqual(["op:ok", "op:ok", "ok"]);
  });

  it("a wrong line is a mistake, not a gap, and is the first mistake", () => {
    const g = gradeSteps(P, ["-8x -8x", "-4x - 1 = 9", "+1 +1", "-4x = 10"]);
    expect(g.steps.map((s) => s.kind === "eq" && s.verdict)).toEqual([false, "wrong", false, "ok"]);
    expect(g.firstMistake).toBe(2);
    expect(g.state).toBe("mistake");
  });
});

describe("each row marked on its own [G-ONESIDE]", () => {
  it("one side only", () => {
    expect(kinds(["-8x", "4x - 1 = -9"])).toEqual(["op:one-side", "wrong"]);
    expect(gradeSteps(P, ["-8x", "4x - 1 = -9"]).firstMistake).toBe(2);
  });
  it("not the same on each side", () => {
    expect(kinds(["-8x -4x"])[0]).toBe("op:mismatch");
  });
  it("× 0 and ÷ 0", () => {
    expect(kinds(["×0 ×0"])[0]).toBe("op:invalid");
    expect(kinds(["÷0 ÷0"])[0]).toBe("op:invalid");
  });
  it("a bad row with right lines around it is still not solved", () => {
    const g = gradeSteps("2x = 4", ["÷2", "x = 2"]);
    expect(g.state).toBe("op-problem");
  });
});

describe("right but not finished [G-UNFINISHED]", () => {
  it("halfway", () => {
    expect(gradeSteps(P, ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8"]).state).toBe("unfinished");
  });
  it("last line is a row", () => {
    expect(gradeSteps(P, ["-8x -8x", "-4x - 1 = -9", "+1 +1"]).state).toBe("unfinished");
  });
  it("unsimplified number", () => {
    expect(gradeSteps(P, ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = -8/-4"]).state).toBe("simplify");
    expect(gradeSteps("4x = 8", ["÷4 ÷4", "x = 8/4"]).state).toBe("simplify");
    expect(gradeSteps("4x = 8", ["÷4 ÷4", "1x = 2"]).state).toBe("simplify");
    expect(gradeSteps("4x = 6", ["÷4 ÷4", "x = 3/2"]).state).toBe("solved");
    expect(gradeSteps("4x = 6", ["÷4 ÷4", "x = 6/4"]).state).toBe("simplify");
    expect(gradeSteps("4x = 10", ["÷4 ÷4", "x = 2.5"]).state).toBe("solved");
  });
  it("number = x counts as finished", () => {
    expect(gradeSteps("9x - 2 = 10x + 6", ["-9x -9x", "-2 = x + 6", "-6 -6", "-8 = x"]).state).toBe("solved");
  });
  it("the old false SOLVED cases are no longer solved", () => {
    expect(gradeSteps("2x = 4", ["x = 4 - 2", "x = 2"]).state).not.toBe("solved");
    expect(gradeSteps("4x + 7 = 2x + 19", ["x = 6"]).state).toBe("gaps");
    expect(gradeSteps("2x = 6", ["x = -24/8 + 6"]).state).not.toBe("solved");
  });
});

describe("extra moves [G-EXTRA]", () => {
  it("a move that cancels no term", () => {
    const g = gradeSteps("2x + 4 = 10", ["+3 +3", "2x + 7 = 13"]);
    expect(g.steps[0]).toMatchObject({ kind: "op", verdict: "ok", extra: true });
  });
  it("moving x to the other side cancels a term, so it is not extra (reviewers, 11 Dec)", () => {
    expect(gradeSteps("-4x - 1 = -9", ["+4x +4x", "-1 = -9 + 4x"]).steps[0]).toMatchObject({ verdict: "ok", extra: false });
    expect(gradeSteps("9x - 2 = 10x + 6", ["-10x -10x", "-x - 2 = 6"]).steps[0]).toMatchObject({ verdict: "ok", extra: false });
    expect(gradeSteps("3x + 12 = 27", ["÷3 ÷3", "x + 4 = 9"]).steps[0]).toMatchObject({ verdict: "ok", extra: false });
  });
  it("a useful move is not extra, whichever side x ends up on", () => {
    expect(gradeSteps(P, ["-4x -4x", "-1 = 4x - 9"]).steps[0]).toMatchObject({ verdict: "ok", extra: false });
    expect(gradeSteps("2x + 4 = 10", ["÷2 ÷2", "x + 2 = 5"]).steps[0]).toMatchObject({ verdict: "ok", extra: false });
  });
  it("moves left to solve", () => {
    expect(movesLeft(parseEquation(P))).toBe(3);
    expect(movesLeft(parseEquation("-4x - 1 = -9"))).toBe(2);
    expect(movesLeft(parseEquation("x = 2"))).toBe(0);
    expect(movesLeft(parseEquation("-8 = x"))).toBe(0);
  });
});

describe("quicker way [G-TIP]", () => {
  it("a line left uncollected after a move", () => {
    const g = gradeSteps(P, ["-8x -8x", "4x - 8x - 1 = -9", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = 2"]);
    expect(g.state).toBe("solved");
    expect(g.tip).toMatchObject({ kind: "collect", op: "-8x", terms: "4x - 8x", next: "-4x - 1 = -9" });
  });
  it("an extra move", () => {
    const g = gradeSteps("2x + 4 = 10", ["+3 +3", "2x + 7 = 13", "-7 -7", "2x = 6", "÷2 ÷2", "x = 3"]);
    expect(g.state).toBe("solved");
    expect(g.tip).toMatchObject({ kind: "extra", op: "+3", used: 3, needed: 2 });
  });
  it("no tip for complete, short working, or before SOLVED", () => {
    expect(gradeSteps(P, ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = 2"]).tip).toBeNull();
    expect(gradeSteps(P, ["-8x -8x", "4x - 8x - 1 = -9", "-4x - 1 = -9"]).tip).toBeNull();
  });
});

describe("[T-CHAIN] chained = in the step grader", () => {
  it("[T-CHAIN] is the first mistake, not unclear", () => {
    // −9 + 1 and −8 agree, but "−4x − 1 = −8" is not what the line above gives: = used as "gives".
    const g = gradeSteps("4x - 1 = 8x - 9", ["-8x -8x", "-4x - 1 = -9 + 1 = -8", "-4x = -8", "÷-4 ÷-4", "x = 2"]);
    expect(g.firstMistake).toBe(2);
    expect(g.state).toBe("mistake");
  });
});

describe("[G-WRONGOP] a row that undoes the wrong way", () => {
  it("[G-WRONGOP] −3 on 3x, ÷2 on x/2, ×3 on 3x, +8x where 8x is: crossed, with the move that undoes it", () => {
    expect(gradeSteps("3x = 24", ["-3 -3", "x = 21"]).steps[0]).toMatchObject({ kind: "op", verdict: "wrong-op", undo: "÷ 3" });
    expect(gradeSteps("x/2 = 7", ["÷2 ÷2", "x = 3.5"]).steps[0]).toMatchObject({ verdict: "wrong-op", undo: "× 2" });
    expect(gradeSteps("3x = 24", ["×3 ×3", "9x = 72"]).steps[0]).toMatchObject({ verdict: "wrong-op", undo: "÷ 3" });
    expect(gradeSteps(P, ["+8x +8x", "12x - 1 = 16x - 9"]).steps[0]).toMatchObject({ verdict: "wrong-op", undo: "−8x" });
  });
  it("[G-WRONGOP] the line under it follows the student's own move: follow-through, not the first mistake", () => {
    const g = gradeSteps("3x = 24", ["-3 -3", "x = 21"]);
    expect(g.firstMistake).toBeNull();
    expect(g.state).toBe("op-problem");
    expect(g.steps[1]).toMatchObject({ kind: "eq", verdict: "ok", followThrough: true, gap: false });
  });
});

describe("[G-MOVE] the line a row should give", () => {
  it("[G-MOVE] expectedBefore applies the rows since the last equation", () => {
    expect(expectedBefore(P, ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-5x = -8"], 4)).toBe("-4x = -8");
    expect(expectedBefore(P, ["-8x -8x", "-4x - 1 = 9"], 2)).toBe("-4x - 1 = -9");
    expect(expectedBefore(P, ["-4x - 1 = -9"], 1)).toBeNull();
  });
});

describe("[G-YEAR7] how Year 7s write", () => {
  it("[G-YEAR7] dividing in place (4x/4 = 8/4) shows the move: no gap", () => {
    expect(gradeSteps("4x = 8", ["4x/4 = 8/4", "x = 2"])).toMatchObject({ state: "solved" });
  });
  it("[G-YEAR7] a check line after the answer is right and doesn't stop SOLVED", () => {
    const g = gradeSteps(P, ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = 2", "4(2) - 1 = 8(2) - 9"]);
    expect(g.state).toBe("solved");
    expect(g.steps[6]).toMatchObject({ kind: "eq", verdict: "ok", check: true });
  });
  it("[G-YEAR7] two moves in one row are read as one row per side", () => {
    expect(parseOpRow("-4x - 9  -4x - 9")).toMatchObject({ left: { kind: "+" }, right: { kind: "+" } });
    expect(gradeSteps("2x + 9 = 4x + 1", ["-4x-9  -4x-9", "-2x = -8", "÷-2 ÷-2", "x = 4"]).state).toBe("solved");
  });
});

describe("[T-CHAIN] true chains in the step grader", () => {
  it("[T-CHAIN] x = 8/4 = 2 after ÷4 is right and solved", () => {
    expect(gradeSteps("4x = 8", ["÷4 ÷4", "x = 8/4 = 2"]).state).toBe("solved");
  });
});
