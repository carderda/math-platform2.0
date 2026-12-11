import { classifierFromEnv, classifyWorking } from "../../../lib/classify-server";
import { clientKey, makeLimiter } from "../../../lib/rate-limit";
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
  const client = clientKey(request.headers);
  const classifier = classifierFromEnv();
  // The rate limit is checked first so a flood never spends the day's allowance; the cap is only spent on a call.
  const limited = !!classifier && !allow(client);
  const out = await classifyWorking(body, limited ? null : classifier, undefined, async () => (await spend)());
  const why = limited && out.why === "no-key" ? "rate-limited" : out.why;
  if (why && why !== "no-mistake") console.warn(`[classify] no label: ${why}`);
  return Response.json({ label: out.label }, { status: out.why === "bad-input" ? 400 : 200 });
}
