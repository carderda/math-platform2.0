import { describe, expect, it } from "vitest";
import { Q, gradeSteps, inferOpRow, inferOpRows, movesLeft, parseEquation, parseOpRow } from "../src";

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
  it("moving a term that was already in place", () => {
    const g = gradeSteps("-4x - 1 = -9", ["+4x +4x", "-1 = -9 + 4x"]);
    expect(g.steps[0]).toMatchObject({ kind: "op", verdict: "ok", extra: true });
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
    const g = gradeSteps("-4x - 1 = -9", ["+4x +4x", "-1 = -9 + 4x", "+9 +9", "8 = 4x", "÷4 ÷4", "2 = x"]);
    expect(g.state).toBe("solved");
    expect(g.tip).toMatchObject({ kind: "extra", op: "+4x", used: 3, needed: 2 });
  });
  it("no tip for complete, short working, or before SOLVED", () => {
    expect(gradeSteps(P, ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -8", "÷-4 ÷-4", "x = 2"]).tip).toBeNull();
    expect(gradeSteps(P, ["-8x -8x", "4x - 8x - 1 = -9", "-4x - 1 = -9"]).tip).toBeNull();
  });
});
