import { type Classifier, buildRequest, linearDomain, liveClassifier } from "@mf/classifier";
import { letterOf, swapLetter } from "@mf/engine";
import { MAX_LINE_CHARS } from "./limits";

/**
 * Names the misconception behind the first crossed line, live, at Submit (SPEC section 2 step 3, S-LABEL).
 * Server-only: the API key never reaches the page. Any failure (no key, timeout, refusal, bad input) answers
 * `label: null`, and the tutor falls back to its generic wording; the student is never kept waiting on it.
 */
// @spec S-LABEL

export interface ClassifyInput {
  problem: string;
  lines: string[];
}
export interface ClassifyOutput {
  label: string | null;
  /** Why there is no label, for logs; never shown to the student. */
  why?: "bad-input" | "no-mistake" | "no-key" | "rate-limited" | "capped" | "timeout" | "error";
}

const MAX_LINES = 24; // the whole working, both-sides rows too (G-ONE)
const MAX_CHARS = MAX_LINE_CHARS;
export const TIMEOUT_MS = 20_000;

export function parseInput(body: unknown): ClassifyInput | null {
  if (!body || typeof body !== "object") return null;
  const { problem, lines } = body as Record<string, unknown>;
  if (typeof problem !== "string" || problem.length === 0 || problem.length > MAX_CHARS) return null;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_LINES) return null;
  if (!lines.every((l) => typeof l === "string" && l.length <= MAX_CHARS)) return null;
  // V-SCREENS: asked in x whatever the question's letter, so the label (and every recorded answer) is the same.
  try {
    const letter = letterOf(problem);
    return { problem: swapLetter(problem, letter), lines: (lines as string[]).map((l) => swapLetter(l, letter)) };
  } catch {
    return null; // two letters
  }
}

/** The live classifier when ANTHROPIC_API_KEY is set, else null. */
export const classifierFromEnv = (): Classifier | null => (process.env.ANTHROPIC_API_KEY ? liveClassifier(undefined, 0) : null);

export async function classifyWorking(
  body: unknown,
  classifier: Classifier | null,
  timeoutMs = TIMEOUT_MS,
  /** Asked only right before a paid call (the daily spend cap, R-LIVE); false means no call. */
  mayCall: () => Promise<boolean> = async () => true,
): Promise<ClassifyOutput> {
  const input = parseInput(body);
  if (!input) return { label: null, why: "bad-input" };
  let facts;
  try {
    facts = linearDomain.check({ problem: input.problem, steps: input.lines });
  } catch {
    return { label: null, why: "bad-input" };
  }
  if (facts.firstWrongLine === null) return { label: null, why: "no-mistake" };
  if (facts.ruleLabel) return { label: facts.ruleLabel }; // T-CHAIN, G-WRONGOP: settled by the checker, no call
  if (!classifier) return { label: null, why: "no-key" };
  let may = false;
  try {
    may = await mayCall();
  } catch {
    /* the cap can't be read: fail closed */
  }
  if (!may) return { label: null, why: "capped" };
  // The whole working, exactly as the eval sends it, so the published accuracy measures this prompt.
  const req = buildRequest(linearDomain, { problem: input.problem, steps: input.lines }, "pipeline", facts);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((res) => (timer = setTimeout(() => res("timeout"), timeoutMs)));
  try {
    const out = await Promise.race([classifier(req), timeout]);
    if (out === "timeout") return { label: null, why: "timeout" };
    return { label: out.label };
  } catch {
    return { label: null, why: "error" };
  } finally {
    clearTimeout(timer);
  }
}
