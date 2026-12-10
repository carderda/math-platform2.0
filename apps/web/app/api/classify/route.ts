import { classifierFromEnv, classifyWorking } from "../../../lib/classify-server";
import { makeLimiter } from "../../../lib/rate-limit";
import { makeSpendCap, storeFromEnv } from "../../../lib/spend-cap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 2_048;
const allow = makeLimiter();
const spend = storeFromEnv().then((store) => makeSpendCap(store));

/**
 * The browser only ever gets `{ label }`: why there is none stays in the server log.
 * Rate-limited and under the daily spend cap before any paid call (S-LABEL, R-LIVE).
 */
// @spec R-LIVE
export async function POST(request: Request): Promise<Response> {
  const text = await request.text();
  if (text.length > MAX_BODY) return Response.json({ label: null }, { status: 413 });
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* bad JSON is bad input */
  }
  const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const classifier = classifierFromEnv();
  // The rate limit is checked first so a flood never spends the day's allowance; the cap is only spent on a call.
  const paid = classifier && allow(client) ? classifier : null;
  const out = await classifyWorking(body, paid, undefined, async () => (await spend)());
  if (out.why && out.why !== "no-mistake") console.warn(`[classify] no label: ${out.why}`);
  return Response.json({ label: out.label }, { status: out.why === "bad-input" ? 400 : 200 });
}
