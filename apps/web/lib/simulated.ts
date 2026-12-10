import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { toLatex } from "./latex";

export type SimSet = "dev" | "heldout" | "correct";

/** One transcribed line of a simulated student's handwriting. */
export interface SimLine {
  text: string;
  latex: string;
  /** Seed for the ink composer, so the handwriting is the same on every visit. */
  seed: number;
}
export interface SimWorking {
  id: string;
  set: SimSet;
  problem: string;
  lines: SimLine[];
}

interface BenchItem { id: string; split: SimSet; problem: string; steps: string[] }

const seedFor = (id: string, line: number): number => {
  let h = 2166136261;
  for (const c of `${id}:${line}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};

let cache: SimWorking[] | null = null;

/**
 * Every simulated student's working (the 50 benchmark items). Handwriting is the input layer; each line
 * carries its transcription as text (what the checker reads) and LaTeX. SPEC section 3.
 */
// @spec S-INK
export function simulatedWorkings(): SimWorking[] {
  if (cache) return cache;
  // works whether the app runs from apps/web (npm -w) or the repo root
  const rel = path.join("data", "benchmark", "benchmark.json");
  const file = [path.join(process.cwd(), rel), path.join(process.cwd(), "..", "..", rel)].find((f) => existsSync(f));
  if (!file) throw new Error(`benchmark not found from ${process.cwd()}`);
  const items = (JSON.parse(readFileSync(file, "utf8")) as { items: BenchItem[] }).items;
  cache = items.map((it) => ({
    id: it.id,
    set: it.split,
    problem: it.problem,
    lines: it.steps.map((text, i) => ({ text, latex: toLatex(text), seed: seedFor(it.id, i + 1) })),
  }));
  return cache;
}

export const simulatedWorking = (id: string): SimWorking | undefined => simulatedWorkings().find((w) => w.id === id);
