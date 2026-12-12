import { describe, expect, it } from "vitest";
import { lastLabel, recordAttempt, withLabel } from "../lib/attempts";
import { markWorking } from "../lib/marks";

const P = "4x + 7 = 2x + 19";

describe("[S-ATTEMPTS] attempts", () => {
  it("[S-ATTEMPTS] keeps every marked Submit, numbered, with its marks", () => {
    const w1 = ["4x - 2x = 19 + 7", "2x = 26", "x = 13"];
    const w2 = ["-2x -2x", "2x + 7 = 19", "-7 -7", "2x = 12", "÷2 ÷2", "x = 6"];
    let list = recordAttempt([], w1, markWorking(P, w1));
    list = recordAttempt(list, w2, markWorking(P, w2));
    expect(list.map((a) => [a.n, a.firstMistake, a.solved])).toEqual([
      [1, 1, false],
      [2, null, true],
    ]);
    expect(list[0]!.lines).toEqual(w1);
    expect(list[0]!.label).toBeUndefined(); // still asking
    expect(list[1]!.label).toBeNull(); // nothing to ask about
  });
  it("[S-ATTEMPTS] unreadable work is not an attempt", () => {
    expect(recordAttempt([], ["2x = = 1"], markWorking(P, ["2x = = 1"]))).toEqual([]);
  });
  it("[S-ATTEMPTS] a late label lands on its own attempt", () => {
    const w = ["4x - 2x = 19 + 7"];
    let list = recordAttempt([], w, markWorking(P, w));
    list = recordAttempt(list, w, markWorking(P, w));
    list = withLabel(list, 1, "transpose-sign");
    expect(list.map((a) => a.label)).toEqual(["transpose-sign", undefined]);
    expect(lastLabel(list)).toBe("transpose-sign");
  });
});

describe("[G-ONE] a wrong-opposite row is an attempt's crossed line", () => {
  it("[G-ONE] the row is recorded as the first crossed line and its label is asked for", () => {
    const lines = ["-2 -2", "x = 2"];
    const [a] = recordAttempt([], lines, markWorking("2x = 4", lines));
    expect(a).toMatchObject({ firstMistake: 1, label: undefined });
  });
});
