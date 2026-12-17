import { describe, expect, it } from "vitest";
import { type Pair, ParseError, gradePair, makePair, makeRng, parseLine2, solvePair, solveText } from "../src";

const CANCEL: Pair = ["3x + y = 11", "x + y = 5"];
const ALONE: Pair = ["y = 2x - 1", "3x + y = 9"];
const marks = (pair: Pair, lines: string[]) =>
  gradePair(pair, lines).steps.map((s) => (s.kind === "unclear" ? "?" : s.verdict === "ok" ? "ok" : s.followThrough ? "follow" : "wrong")).join(" ");

describe("[SOE-MARK] a line is right if it is true at the answer", () => {
  it.each<[Pair, string]>([
    [CANCEL, "4x + 2y = 16"], [CANCEL, "2x = 6"], [CANCEL, "3 + y = 5"], [CANCEL, "y = 5 - x"], [CANCEL, "6x + 2y = 22"], [CANCEL, "0 = 0"], [CANCEL, "11 = 3x + y"],
    [ALONE, "3x + (2x - 1) = 9"], [ALONE, "5x - 1 = 9"], [ALONE, "y = 2(2) - 1"], [ALONE, "2x − 1 = 2x − 1"], [ALONE, "X = 2"],
    [["x + 2y = 9", "x - y = 3"], "3y = 6"], [["y = 2x - 1", "3x - y = 3"], "3x - (2x - 1) = 3"], [["y = x + 3", "3x + 2y = 16"], "3x + 2(x + 3) = 16"],
  ])("%s: %s is right", (pair, line) => expect(marks(pair, [line])).toBe("ok"));

  it.each<[Pair, string]>([
    [CANCEL, "4x = 16"], [CANCEL, "2x = 16"], [ALONE, "3(2x - 1) + y = 9"], [["x + y = 7", "x - y = 3"], "2x = 7"],
    [["x + 2y = 9", "x - y = 3"], "y = 6"], [["y = 2x - 1", "3x - y = 3"], "3(2x - 1) - y = 3"], [["y = 2x - 1", "3x - y = 3"], "3x - 2x - 1 = 3"], [["y = x + 3", "3x + 2y = 16"], "3x + x + 3 = 16"],
    [CANCEL, "0 = 5"],
  ])("%s: %s is wrong", (pair, line) => expect(marks(pair, [line])).toBe("wrong"));

  it("[SOE-MARK] later lines that follow from the mistake are follow-through; a new mistake is not", () => {
    expect(marks(CANCEL, ["4x = 16", "x = 4", "y = 1"])).toBe("wrong follow follow");
    expect(marks(CANCEL, ["4x = 16", "x = 4", "4 + y = 5", "y = 1"])).toBe("wrong follow follow follow");
    expect(marks(CANCEL, ["4x = 16", "x = 5"])).toBe("wrong wrong");
    expect(marks(CANCEL, ["4x = 16", "x = 4", "y = 3"])).toBe("wrong follow wrong");
    expect(marks(CANCEL, ["0 = 5", "x = 99"])).toBe("wrong wrong");
    // An always-true line, or a line that contradicts an earlier one, doesn't make everything after it follow.
    expect(marks(CANCEL, ["4x = 16", "5 = 5", "x = 99", "y = 77"])).toBe("wrong ok wrong wrong");
    expect(marks(CANCEL, ["2x = 6", "x = 4", "x = 17"])).toBe("ok wrong wrong");
    expect(marks(CANCEL, ["x = 3", "3 + y = 5", "y = 8", "y = 7"])).toBe("ok ok wrong wrong");
    expect(marks(CANCEL, ["x = 6 - y", "x + y = 99"])).toBe("wrong wrong");
  });

  it("[SOE-MARK] is finished when both letters have a value, on two lines or one, and not before", () => {
    expect(gradePair(CANCEL, ["2x = 6", "x = 3", "y = 2"]).solved).toBe(true);
    expect(gradePair(CANCEL, ["2x = 6", "x = 3, y = 2"]).solved).toBe(true);
    expect(gradePair(CANCEL, ["3 = x and 2 = y"]).solved).toBe(true);
    expect(gradePair(CANCEL, ["2x = 6", "x = 3"])).toMatchObject({ solved: false, missing: ["y"] });
    expect(gradePair(CANCEL, ["0 = 0"]).missing).toEqual(["x", "y"]);
    expect(gradePair(ALONE, ["x = 2", "y = 2(2) - 1"]).missing).toEqual(["y"]);
    expect(gradePair(CANCEL, ["x = 6/2", "y = 2"])).toMatchObject({ solved: false, unsimplified: ["x"] });
    expect(gradePair(CANCEL, ["x = 3, y = 1"])).toMatchObject({ solved: false, firstWrong: 1 });
  });

  it("[SOE-MARK] a copied equation number is a label, never times 2", () => {
    for (const t of ["(2) x + y = 5", "x + y = 5 (2)", "2x = 6 (3)", "(1) 3x + y = 11", "(1): 3x + y = 11"]) expect(marks(CANCEL, [t]), t).toBe("ok");
    expect(marks(CANCEL, ["(3) 4x = 16"])).toBe("wrong");
    expect(marks(CANCEL, ["(1) + (2) = 16"])).toBe("?");
    expect(gradePair(CANCEL, ["x = 3 (4)", "(5) y = 2"]).solved).toBe(true);
    // still maths when that is what makes it true
    expect(marks(["y = 3x", "x + y = 8"], ["y = 3 (2)", "y = 3(2)", "(2)x = 4"])).toBe("ok ok ok");
    for (let seed = 0; seed < 2000; seed++) {
      const { pair } = makePair(seed);
      expect(marks(pair, pair.flatMap((t, i) => [`(${i + 1}) ${t}`, `${t} (${i + 1})`])), String(pair)).toBe("ok ok ok ok");
    }
  });

  it("[SOE-MARK] reads an ordered pair, a trailing comma and a value in brackets", () => {
    for (const t of ["(3, 2)", "(x, y) = (3, 2)", "x = 3, y = 2,", "x = (3) and y = 2"]) expect(gradePair(CANCEL, [t]).solved, t).toBe(true);
    expect(marks(CANCEL, ["(2, 3)"])).toBe("wrong");
  });

  it("[SOE-MARK] a line it can't read is unclear, never wrong", () => {
    for (const t of ["", "hello", "2x + 3", "2z = 4", "x * y = 6", "1/x = 3", "x = 1/0", "2x = 6 = 3", "(1) + (2)", "x = ("]) expect(marks(CANCEL, [t]), t).toBe("?");
  });

  it("[SOE-MARK] one equation with two letters, and a pair without one answer, are still refused", () => {
    expect(() => solveText("x + y = 7")).toThrow("Two letters");
    expect(() => solvePair(["x + y = 7", "2x + 2y = 14"])).toThrow(ParseError);
    expect(() => solvePair(["x + y = 7", "x + y = 8"])).toThrow(ParseError);
  });

  it("[SOE-MARK] generated right working is never crossed, and a false line always is", () => {
    for (let seed = 0; seed < 500; seed++) {
      const { pair, x, y } = makePair(seed);
      const rng = makeRng(seed + 9000);
      const [p, q] = pair.map(parseLine2) as [ReturnType<typeof parseLine2>, ReturnType<typeof parseLine2>];
      const mix = (j: number, k: number) => [p.x, p.y, p.k].map((c, i) => c.toNumber() * j + [q.x, q.y, q.k][i]!.toNumber() * k) as [number, number, number];
      const [a, b, c] = mix(rng.nz(-3, 3), rng.int(-3, 3));
      const ok = [`${a}x + ${b}y = ${-c}`, `${a}x = ${-c} - ${b}y`, `x = ${x}`, `${y} = y`];
      expect(gradePair(pair, ok), `${pair} | ${ok}`).toMatchObject({ solved: true, firstWrong: null });
      const off = rng.nz(-5, 5);
      expect(marks(pair, [`${a}x + ${b}y = ${-c + off}`]), String(pair)).toBe("wrong");
    }
  });

  it("[SOE-MARK] random input never throws", () => {
    const rng = makeRng(7);
    const bits = ["x", "y", "X", "2", "10", "0", ".", "+", "-", "−", "*", "/", "÷", "(", ")", "=", " ", ",", " and ", "z", "no solution", "∞"];
    for (let i = 0; i < 5000; i++) {
      const lines = Array.from({ length: rng.int(1, 4) }, () => Array.from({ length: rng.int(0, 10) }, () => rng.pick(bits)).join(""));
      expect(() => gradePair(i % 2 ? CANCEL : ALONE, lines), JSON.stringify(lines)).not.toThrow();
    }
  });
});

describe("[SOE-MAKE] two-equation problems", () => {
  const made = Array.from({ length: 1000 }, (_, seed) => makePair(seed));

  it("[SOE-MAKE] 1,000 problems all keep the rules", () => {
    for (const { pair, kind, x, y } of made) {
      const at = solvePair(pair);
      expect([at.x.toNumber(), at.y.toNumber()], String(pair)).toEqual([x, y]);
      for (const v of [x, y]) expect(Number.isInteger(v) && v !== 0 && Math.abs(v) <= 6).toBe(true);
      expect(x).not.toBe(y);
      for (const t of pair) {
        expect(parseLine2(t).k.isZero(), t).toBe(false);
        expect(Math.abs(parseLine2(t).k.toNumber()), t).toBeLessThanOrEqual(30);
      }
      const [p, q] = pair.map(parseLine2) as [ReturnType<typeof parseLine2>, ReturnType<typeof parseLine2>];
      if (kind === "cancel") expect([p.x.eq(q.x), p.y.eq(q.y), p.y.eq(q.y.neg())].some(Boolean), String(pair)).toBe(true);
      else expect(pair.filter((t) => /^[xy] = /.test(t)), String(pair)).toHaveLength(1);
    }
  });

  it("[SOE-MAKE] has both kinds, and some with 2 or more in front of the replaced letter", () => {
    const alone = made.filter((m) => m.kind === "alone");
    expect(alone.length).toBeGreaterThan(400);
    expect(alone.length).toBeLessThan(600);
    const inFront = alone.filter(({ pair }) => {
      const letter = pair.find((t) => /^[xy] = /.test(t))![0];
      return new RegExp(`[2-9]${letter}`).test(pair.find((t) => !/^[xy] = /.test(t))!);
    });
    expect(inFront.length).toBeGreaterThan(100);
    expect(alone.length - inFront.length).toBeGreaterThan(50);
    for (const size of [-6, -1, 1, 6]) expect(made.filter((m) => m.x === size || m.y === size).length, String(size)).toBeGreaterThan(50);
  });

  it("[SOE-MAKE] the same seed always gives the same problem, for any seed", () => {
    expect(makePair(4)).toEqual(makePair(4));
    for (const s of [-1, 0, 2 ** 31, 999_999_999]) expect(() => makePair(s)).not.toThrow();
  });
});
