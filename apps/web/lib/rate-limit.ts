/**
 * A small in-memory limit on paid classifier calls, until the M5 spend cap lands: per client and overall.
 * Per server instance, so it bounds cost on one dev or demo box; it is not a distributed limiter.
 */
// @spec S-LABEL
export interface Limits {
  perClientPerMinute: number;
  totalPerHour: number;
}
export const LIMITS: Limits = { perClientPerMinute: 10, totalPerHour: 300 };

export function makeLimiter(limits: Limits = LIMITS, now: () => number = Date.now) {
  const clients = new Map<string, number[]>();
  let total: number[] = [];
  return (client: string): boolean => {
    const t = now();
    total = total.filter((x) => t - x < 3_600_000);
    const mine = (clients.get(client) ?? []).filter((x) => t - x < 60_000);
    if (mine.length >= limits.perClientPerMinute || total.length >= limits.totalPerHour) {
      clients.set(client, mine);
      return false;
    }
    mine.push(t);
    total.push(t);
    clients.set(client, mine);
    if (clients.size > 10_000) clients.clear(); // bound memory
    return true;
  };
}

/**
 * Which client a request is from. Netlify's own client-IP header can't be set by the browser. x-forwarded-for's
 * first entry can be (a proxy appends), so the fallback is its last entry, the one the nearest proxy added.
 */
// @spec R-LIVE
export const clientKey = (h: Headers): string =>
  h.get("x-nf-client-connection-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
