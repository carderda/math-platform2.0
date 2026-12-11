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

/** Takes one call from today's allowance; false when the day is used up, or the count can't be read in time. */
export function makeSpendCap(store: CountStore, limit = DAILY_CALLS, now: () => number = Date.now, timeoutMs = 3_000) {
  const take = async (day: string): Promise<boolean> => {
    const t0 = Date.now();
    const used = await store.get(day);
    const t1 = Date.now();
    if (used >= limit) return false;
    await store.set(day, used + 1);
    console.info(`[spend-cap] ${used + 1}/${limit} today (read ${t1 - t0} ms, write ${Date.now() - t1} ms)`);
    return true;
  };
  // One take at a time on this instance: a read-then-write that overlaps another would count two calls as one.
  let queue: Promise<unknown> = Promise.resolve();
  const takeInTurn = (day: string): Promise<boolean> => {
    const next = queue.then(() => take(day));
    queue = next.catch(() => undefined);
    return next;
  };
  return async (): Promise<boolean> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<"late">((res) => (timer = setTimeout(() => res("late"), timeoutMs)));
    try {
      const ok = await Promise.race([takeInTurn(capDay(now())), late]);
      if (ok === "late") {
        console.warn(`[spend-cap] count took over ${timeoutMs} ms, no call`);
        return false;
      }
      return ok;
    } catch (e) {
      console.warn(`[spend-cap] count unavailable, no call: ${(e as Error).message}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
}

/** On Netlify the count lives in Netlify Blobs (shared by every function instance); elsewhere in memory. */
export async function storeFromEnv(): Promise<CountStore> {
  const onNetlify = !!process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY === "true" || "netlifyBlobsContext" in globalThis;
  console.info(`[spend-cap] store: ${onNetlify ? "netlify-blobs" : "memory"}`);
  if (!onNetlify) return memoryStore();
  const { getStore } = await import("@netlify/blobs");
  const blobs = getStore("spend-cap");
  return {
    get: async (d) => Number((await blobs.get(d, { type: "json" })) ?? 0),
    set: async (d, n) => void (await blobs.setJSON(d, n)),
  };
}
