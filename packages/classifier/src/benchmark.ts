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
