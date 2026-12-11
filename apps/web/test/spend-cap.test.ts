import { describe, expect, it } from "vitest";
import { clientKey } from "../lib/rate-limit";
import { type CountStore, DAILY_CALLS, capDay, makeSpendCap, memoryStore } from "../lib/spend-cap";

describe("[R-LIVE] daily spend cap", () => {
  it("[R-LIVE] 440 worst-case calls stay under $1 at Haiku 5.5 prices", () => {
    const worst = (2_000 * 0.1 + 4_096 * 0.5) / 1_000_000;
    expect(DAILY_CALLS * worst).toBeLessThan(1);
  });
  it("[R-LIVE] allows up to the limit, then refuses until the Brisbane day turns", async () => {
    let t = Date.UTC(2026, 11, 10, 13, 0); // 11pm in Brisbane
    const cap = makeSpendCap(memoryStore(), 3, () => t);
    expect([await cap(), await cap(), await cap(), await cap()]).toEqual([true, true, true, false]);
    t += 60 * 60_000; // midnight in Brisbane
    expect(capDay(t)).toBe("2026-12-11");
    expect(await cap()).toBe(true);
  });
  it("[R-LIVE] fails closed when the count can't be read", async () => {
    const broken: CountStore = { get: () => Promise.reject(new Error("down")), set: () => Promise.resolve() };
    expect(await makeSpendCap(broken)()).toBe(false);
  });
  it("[R-LIVE] a count that never answers fails closed, quickly", async () => {
    const hung: CountStore = { get: () => new Promise(() => {}), set: () => Promise.resolve() };
    const t0 = Date.now();
    expect(await makeSpendCap(hung, 10, Date.now, 20)()).toBe(false);
    expect(Date.now() - t0).toBeLessThan(1_000);
  });
  it("[R-LIVE] parallel requests are each counted, so the cap can't be overshot", async () => {
    const m = new Map<string, number>();
    const slow: CountStore = {
      get: async (d) => (await new Promise((r) => setTimeout(r, 5)), m.get(d) ?? 0),
      set: async (d, n) => (await new Promise((r) => setTimeout(r, 5)), void m.set(d, n)),
    };
    const cap = makeSpendCap(slow, 3);
    const got = await Promise.all(Array.from({ length: 10 }, () => cap()));
    expect(got.filter(Boolean)).toHaveLength(3);
    expect(m.get(capDay(Date.now()))).toBe(3);
  });
  it("[R-LIVE] the rate-limit key can't be picked by the browser", () => {
    expect(clientKey(new Headers({ "x-nf-client-connection-ip": "1.2.3.4", "x-forwarded-for": "6.6.6.6" }))).toBe("1.2.3.4");
    expect(clientKey(new Headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientKey(new Headers())).toBe("local");
  });
});
