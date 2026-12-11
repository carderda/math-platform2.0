// @spec C-PROMPT
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { ClassifyRequest } from "./prompt";

/** Pinned. Changing it means re-recording (`npm run eval:record -- --rerecord`). */
export const MODEL = "claude-haiku-5-5";
/**
 * Haiku 5.5 thinks adaptively and effort is the only lever. Measured on the benchmark (9 Dec 2026): it thought on
 * 6/40 items at "low", 25/40 at "medium", 37/40 at "high"; every wrong label came from a call that did not think.
 * "high" costs ~25% more than "low" (~$0.21 per 1k calls). The report tracks the thinking rate.
 */
export const EFFORT = "high" as const;

export interface Classification {
  readonly label: string;
  readonly reason: string;
  /** The model produced a thinking block before answering. */
  readonly thought?: boolean;
}
export type Classifier = (req: ClassifyRequest) => Promise<Classification>;

/** Stable key for a request: the same prompt to the same model always maps to the same recording. */
export const requestKey = (req: ClassifyRequest, model = MODEL, effort: string = EFFORT): string =>
  createHash("sha256").update(JSON.stringify({ model, effort, system: req.system, user: req.user, labels: req.labels })).digest("hex").slice(0, 16);

/** The subset of the SDK client the live classifier uses (so tests can pass a stub). */
export interface MessagesClient {
  messages: Pick<Anthropic["messages"], "parse">;
}

export class ClassifierError extends Error {}

/** Calls the pinned model with a structured-output schema whose `label` is restricted to `req.labels`. */
/** `maxRetries: 0` for a live route that answers within a deadline: a retry after the route has given up still costs a call. */
export function liveClassifier(client: MessagesClient = new Anthropic(), maxRetries?: number): Classifier {
  if (maxRetries !== undefined && client instanceof Anthropic) client = client.withOptions({ maxRetries });
  return async (req) => {
    const schema = z.object({
      label: z.enum(req.labels as [string, ...string[]]),
      reason: z.string(),
    });
    const res = await client.messages.parse({
      model: MODEL,
      max_tokens: 4096, // room for adaptive thinking before the short JSON answer
      system: req.system,
      messages: [{ role: "user", content: req.user }],
      output_config: { effort: EFFORT, format: zodOutputFormat(schema) },
    });
    if (res.stop_reason === "refusal") throw new ClassifierError(`refused: ${res.stop_details?.category ?? "unknown"}`);
    if (res.stop_reason === "max_tokens") throw new ClassifierError("hit max_tokens before answering");
    const out = res.parsed_output;
    if (!out) throw new ClassifierError("no parsed output");
    return { label: out.label, reason: out.reason, thought: res.content.some((c) => c.type === "thinking") };
  };
}

export interface Recording {
  model: string;
  entries: Record<string, Classification & { tag: string }>;
}

export const loadRecording = (path: string): Recording =>
  existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Recording) : { model: MODEL, entries: {} };

export function saveRecording(path: string, rec: Recording): void {
  const entries = Object.fromEntries(Object.entries(rec.entries).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(path, `${JSON.stringify({ model: rec.model, entries }, null, 2)}\n`);
}

/** Answers only from a recording; a request that was never recorded is an error, never a silent live call. */
export function replayClassifier(rec: Recording): Classifier {
  if (rec.model !== MODEL) throw new ClassifierError(`recording is for ${rec.model}, pinned model is ${MODEL}: re-record`);
  return async (req) => {
    const hit = rec.entries[requestKey(req)];
    if (!hit) throw new ClassifierError(`no recording for this prompt (key ${requestKey(req)}): run npm run eval:record`);
    return { label: hit.label, reason: hit.reason, thought: hit.thought };
  };
}

/** Replays what is recorded and calls `live` for the rest, adding each new answer to `rec`. `rerecord` ignores existing entries. */
export function recordingClassifier(rec: Recording, live: Classifier, rerecord = false): Classifier {
  return async (req) => {
    const key = requestKey(req);
    const hit = rec.entries[key];
    if (hit && !rerecord) return { label: hit.label, reason: hit.reason, thought: hit.thought };
    const out = await live(req);
    rec.entries[key] = { tag: req.tag ?? "", ...out };
    return out;
  };
}
