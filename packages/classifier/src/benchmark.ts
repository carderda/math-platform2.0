import { readFileSync } from "node:fs";
import type { LabeledWorking } from "./domain";

interface BenchItem extends LabeledWorking {
  split: "dev" | "heldout" | "correct";
}

/** The hand-built benchmark (data/benchmark/benchmark.json), split into its three sets. */
export function loadBenchmark(path: string): { taxonomyVersion: string; dev: LabeledWorking[]; heldout: LabeledWorking[]; correct: LabeledWorking[] } {
  const b = JSON.parse(readFileSync(path, "utf8")) as { taxonomy_version: string; items: BenchItem[] };
  const pick = (s: BenchItem["split"]) => b.items.filter((i) => i.split === s).map(({ id, problem, steps, label }) => ({ id, problem, steps, label }));
  return { taxonomyVersion: b.taxonomy_version, dev: pick("dev"), heldout: pick("heldout"), correct: pick("correct") };
}

/**
 * Held-out v1 (data/benchmark/heldout-v1.json): 50 items written by a separate agent that never saw the prompt
 * or the recordings (Carson, 11 Dec 2026). Wrong items (no-match included) are scored; correct ones join the
 * false-alarm set.
 * @spec T-EVAL
 */
export function loadHeldoutV1(path: string): { taxonomyVersion: string; wrong: LabeledWorking[]; correct: LabeledWorking[] } {
  const b = JSON.parse(readFileSync(path, "utf8")) as { taxonomy_version: string; items: LabeledWorking[] };
  const all = b.items.map(({ id, problem, steps, label }) => ({ id, problem, steps, label }));
  return { taxonomyVersion: b.taxonomy_version, wrong: all.filter((i) => i.label !== "correct"), correct: all.filter((i) => i.label === "correct") };
}

/** Everything the eval scores, from the repo root: the v0 benchmark's dev and held-out sets plus held-out v1. */
export function loadEvalInput(root: string): { wrong: Record<string, LabeledWorking[]>; correct: LabeledWorking[] } {
  const v0 = loadBenchmark(`${root}data/benchmark/benchmark.json`);
  const v1 = loadHeldoutV1(`${root}data/benchmark/heldout-v1.json`);
  return { wrong: { dev: v0.dev, heldout: v0.heldout, "heldout-v1": v1.wrong }, correct: [...v0.correct, ...v1.correct] };
}
