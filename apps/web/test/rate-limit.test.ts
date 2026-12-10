import { describe, expect, it } from "vitest";
import { makeLimiter } from "../lib/rate-limit";

describe("[S-LABEL] classifier rate limit", () => {
  it("[S-LABEL] caps calls per client per minute and overall per hour", () => {
    let t = 0;
    const allow = makeLimiter({ perClientPerMinute: 2, totalPerHour: 3 }, () => t);
    expect([allow("a"), allow("a"), allow("a")]).toEqual([true, true, false]);
    expect(allow("b")).toBe(true);
    expect(allow("c")).toBe(false); // hour cap
    t = 3_600_001;
    expect(allow("a")).toBe(true);
  });
});
