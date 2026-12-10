import { classifierFromEnv, classifyWorking } from "../../../lib/classify-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// @spec S-LABEL
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    /* bad JSON is bad input */
  }
  const out = await classifyWorking(body, classifierFromEnv());
  return Response.json(out, { status: out.why === "bad-input" ? 400 : 200 });
}
