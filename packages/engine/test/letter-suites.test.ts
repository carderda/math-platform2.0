/**
 * V-LETTER: the hand-written grader suites, run again with every question and line rewritten in y on the way in and
 * the answer rewritten in x on the way out, so each of their assertions is checked in another letter.
 */
import { describe, vi } from "vitest";

vi.mock("../src", async (original) => {
  const e = await original<typeof import("../src")>();
  const y = (s: string) => e.swapLetter(s, "y");
  const deep = (v: unknown, key = ""): unknown =>
    typeof v === "string" ? (["undo", "aimed", "op", "terms", "next", "reason", "text"].includes(key) ? y(v) : v)
    : Array.isArray(v) ? v.map((x) => deep(x))
    : v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, k)]))
    : v;
  return {
    ...e,
    gradeSteps: (p: string, ls: string[]) => deep(e.gradeSteps(y(p), ls.map(y))),
    checkSolution: (p: string, ls: string[]) => deep(e.checkSolution(y(p), ls.map(y))),
    expectedBefore: (p: string, ls: string[], n: number) => { const r = e.expectedBefore(y(p), ls.map(y), n); return r && y(r); },
    solveText: (s: string) => e.solveText(y(s)),
  };
});

describe("[V-LETTER] the grader suites in y", async () => {
  await import("./steps.test");
  await import("./check.test");
  await import("./one-grader.test");
  await import("./grade8.test");
  await import("./review2.test");
  await import("./properties.test");
});
