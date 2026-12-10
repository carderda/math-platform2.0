import { classifierFromEnv, classifyWorking } from "../../../lib/classify-server";
import { makeLimiter } from "../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 2_048;
const allow = makeLimiter();

/**
 * The browser only ever gets `{ label }`: why there is none stays in the server log.
 * Rate-limited before any paid call (S-LABEL; the full spend cap is M5).
 */
// @spec S-LABEL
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
  const out = await classifyWorking(body, classifier && allow(client) ? classifier : null);
  if (out.why && out.why !== "no-mistake") console.warn(`[classify] no label: ${out.why}`);
  return Response.json({ label: out.label }, { status: out.why === "bad-input" ? 400 : 200 });
}
