import type { Classifier } from "@mf/classifier";
import { describe, expect, it, vi } from "vitest";
import { classifyWorking, parseInput } from "../lib/classify-server";

const P = "4x + 7 = 2x + 19";
const W = ["4x - 2x = 19 + 7", "2x = 26", "x = 13"];

describe("[S-LABEL] classifyWorking", () => {
  it("[S-LABEL] sends the working up to the first crossed line and returns the label", async () => {
    const seen: string[] = [];
    const stub: Classifier = async (req) => {
      seen.push(req.user);
      return { label: "transpose-sign", reason: "r" };
    };
    expect(await classifyWorking({ problem: P, lines: W }, stub)).toEqual({ label: "transpose-sign" });
    expect(seen[0]).toContain("1. 4x - 2x = 19 + 7");
    expect(seen[0]).not.toContain("2x = 26");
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
  it("[S-LABEL] correct working is not sent at all", async () => {
    const spy = vi.fn<Classifier>();
    expect(await classifyWorking({ problem: P, lines: ["2x = 12", "x = 6"] }, spy)).toEqual({ label: null, why: "no-mistake" });
    expect(spy).not.toHaveBeenCalled();
  });
  it("[S-LABEL] rejects oversized or malformed input before any call", () => {
    expect(parseInput({ problem: P, lines: Array(13).fill("x = 1") })).toBeNull();
    expect(parseInput({ problem: P, lines: ["x".repeat(65)] })).toBeNull();
    expect(parseInput({ problem: 3, lines: ["x = 1"] })).toBeNull();
    expect(parseInput(null)).toBeNull();
  });
});
