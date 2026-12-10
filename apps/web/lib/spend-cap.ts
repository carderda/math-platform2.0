/**
 * Daily spend cap on the live classifier (R-LIVE; Carson, 10 Dec 2026: $1 a day).
 *
 * Counted in calls, sized for the worst case so the cap holds without reading token usage: Haiku 5.5 is $0.10 / $0.50
 * per million input / output tokens; a call sends ~2k input tokens and can use at most max_tokens = 4096 output
 * (thinking included), so one call costs at most ~$0.00225 and 440 calls stay under $1 ($0.99). Typical calls cost far less.
 * The day is Brisbane's (UTC+10). Over the cap, or if the count can't be read, no call is made and the tutor uses its
 * generic wording (fail closed: the cap guards money, so an unknown count means no spending).
 */
// @spec R-LIVE

export const DAILY_CALLS = 440;
const BRISBANE_MS = 10 * 3_600_000;
export const capDay = (t: number): string => new Date(t + BRISBANE_MS).toISOString().slice(0, 10);

export interface CountStore {
  get(day: string): Promise<number>;
  set(day: string, n: number): Promise<void>;
}

export function memoryStore(): CountStore {
  const m = new Map<string, number>();
  return { get: async (d) => m.get(d) ?? 0, set: async (d, n) => void m.set(d, n) };
}

/** Takes one call from today's allowance; false when the day is used up or the count can't be read. */
export function makeSpendCap(store: CountStore, limit = DAILY_CALLS, now: () => number = Date.now) {
  return async (): Promise<boolean> => {
    const day = capDay(now());
    try {
      const used = await store.get(day);
      if (used >= limit) return false;
      await store.set(day, used + 1);
      return true;
    } catch (e) {
      console.warn(`[spend-cap] count unavailable, no call: ${(e as Error).message}`);
      return false;
    }
  };
}

/** On Netlify the count lives in Netlify Blobs (shared by every function instance); elsewhere in memory. */
export async function storeFromEnv(): Promise<CountStore> {
  const onNetlify = !!process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY === "true" || "netlifyBlobsContext" in globalThis;
  if (!onNetlify) return memoryStore();
  const { getStore } = await import("@netlify/blobs");
  const blobs = getStore({ name: "spend-cap", consistency: "strong" });
  return {
    get: async (d) => Number((await blobs.get(d, { type: "json" })) ?? 0),
    set: async (d, n) => void (await blobs.setJSON(d, n)),
  };
}
