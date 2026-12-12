import { type Classifier, buildRequest, linearDomain } from "@mf/classifier";
import { describe, expect, it, vi } from "vitest";
import { classifyWorking, parseInput } from "../lib/classify-server";
import { markWorking } from "../lib/marks";

const P = "4x + 7 = 2x + 19";
const W = ["4x - 2x = 19 + 7", "2x = 26", "x = 13"];

describe("[S-LABEL] classifyWorking", () => {
  it("[S-LABEL] sends exactly the prompt the eval measured, and returns the label", async () => {
    const seen: string[] = [];
    const stub: Classifier = async (req) => {
      seen.push(req.user);
      return { label: "transpose-sign", reason: "r" };
    };
    expect(await classifyWorking({ problem: P, lines: W }, stub)).toEqual({ label: "transpose-sign" });
    const w = { problem: P, steps: W };
    expect(seen[0]).toBe(buildRequest(linearDomain, w, "pipeline", linearDomain.check(w)).user);
  });
  it("[S-LABEL] no API key: no label, so the tutor uses generic wording", async () => {
    expect(await classifyWorking({ problem: P, lines: W }, null)).toEqual({ label: null, why: "no-key" });
  });
  it("[S-LABEL] a failing or slow call never blocks the tutor", async () => {
    const boom: Classifier = async () => {
      throw new Error("down");
    };
    expect(await classifyWorking({ problem: P, lines: W }, boom)).toEqual({ label: null, why: "error" });
    const slow: Classifier = () => new Promise(() => {});
    expect(await classifyWorking({ problem: P, lines: W }, slow, 10)).toEqual({ label: null, why: "timeout" });
  });
  it("[R-LIVE] over the daily cap: no call is made and the tutor uses generic wording", async () => {
    let calls = 0;
    const counted: Classifier = async () => {
      calls++;
      return { label: "transpose-sign", reason: "r" };
    };
    expect(await classifyWorking({ problem: P, lines: W }, counted, undefined, async () => false)).toEqual({ label: null, why: "capped" });
    expect(calls).toBe(0);
  });
  it("[R-LIVE] a cap that throws fails closed instead of erroring the route", async () => {
    const spy = vi.fn<Classifier>();
    const out = await classifyWorking({ problem: P, lines: W }, spy, undefined, () => Promise.reject(new Error("no blobs")));
    expect(out).toEqual({ label: null, why: "capped" });
    expect(spy).not.toHaveBeenCalled();
  });
  it("[S-LABEL] correct working is not sent at all", async () => {
    const spy = vi.fn<Classifier>();
    expect(await classifyWorking({ problem: P, lines: ["2x = 12", "x = 6"] }, spy)).toEqual({ label: null, why: "no-mistake" });
    expect(spy).not.toHaveBeenCalled();
  });
  it("[S-LABEL] rejects oversized or malformed input before any call", () => {
    expect(parseInput({ problem: P, lines: Array(25).fill("x = 1") })).toBeNull();
    expect(parseInput({ problem: P, lines: Array(24).fill("x = 1") })).not.toBeNull(); // rows travel too (G-ONE)
    expect(parseInput({ problem: P, lines: ["x".repeat(65)] })).toBeNull();
    expect(parseInput({ problem: 3, lines: ["x = 1"] })).toBeNull();
    expect(parseInput(null)).toBeNull();
  });
});

describe("[T-CHAIN] chained lines need no classifier call", () => {
  it("[T-CHAIN] answers equals-chain from the checker, even with no key", async () => {
    expect(await classifyWorking({ problem: "2x + 3 = 11", lines: ["2x + 3 = 11 - 3 = 8", "x = 4"] }, null)).toEqual({ label: "equals-chain" });
  });
});

describe("[G-ONE] the classifier is told about the line the student sees crossed", () => {
  const firstCrossed = (problem: string, lines: string[]) => {
    const m = markWorking(problem, lines);
    if (m.kind !== "marked") return null;
    const i = m.marks.findIndex((k) => k === "mistake" || k === "op-wrong-op");
    return i < 0 ? null : i + 1;
  };
  const cases: [string, string[]][] = [
    ["2x = 4", ["-2 -2", "x = 2"]],
    ["2x + 4 = 8", ["-4 -4", "2x = 4", "x = 4 - 2"]],
    ["4x - 1 = 8x - 9", ["-8x -8x", "-4x - 1 = -9", "+1 +1", "-4x = -10"]],
    ["4x - 1 = 8x - 9", ["+8x +8x", "12x - 1 = 16x - 9"]],
    ["2x + 3 = 11", ["-3 -3", "2x = 8", "÷2 ÷2", "4 = x"]],
    ["x/2 + 3 = 10", ["x/2 + 3 = 10 - 3 = 7"]],
  ];
  it("[G-ONE] same first crossed line on screen and in the classifier's facts, rows included", () => {
    for (const [p, ls] of cases) expect(linearDomain.check({ problem: p, steps: ls }).firstWrongLine, ls.join(" | ")).toBe(firstCrossed(p, ls));
  });
  it("[G-ONE] a wrong-opposite row is labelled by the checker, with no call", async () => {
    const never: Classifier = async () => {
      throw new Error("called");
    };
    expect(await classifyWorking({ problem: "2x = 4", lines: ["-2 -2", "x = 2"] }, never)).toEqual({ label: "wrong-inverse-op" });
    expect(await classifyWorking({ problem: "4x - 1 = 8x - 9", lines: ["+8x +8x", "12x - 1 = 16x - 9"] }, never)).toEqual({ label: "transpose-sign" });
  });
});
