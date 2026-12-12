import type { LineMark, Marking } from "./marks";
import { workingLines } from "./marks";

/**
 * Every marked Submit is kept as an attempt (attempt 1, attempt 2, ...) for the teacher views (M4).
 * The student only ever sees the current working (S-ATTEMPTS rev 1).
 */
// @spec S-ATTEMPTS
export interface Attempt {
  n: number;
  lines: string[];
  marks: LineMark[];
  /** The first line crossed on screen (a wrong-opposite row counts), or null. */
  firstMistake: number | null;
  solved: boolean;
  /** The classifier's label for the first mistake: undefined while asking, null when there is none. */
  label: string | null | undefined;
}

export function recordAttempt(list: readonly Attempt[], lines: readonly string[], marking: Marking): Attempt[] {
  if (marking.kind !== "marked") return [...list]; // unreadable work is not an attempt: nothing was marked
  const label = marking.firstCrossed === null ? null : undefined;
  return [...list, { n: list.length + 1, lines: workingLines(lines), marks: marking.marks, firstMistake: marking.firstCrossed, solved: marking.solved, label }];
}

/** Fills in the label of attempt `n` when the classifier answers (late answers land on the right attempt). */
export const withLabel = (list: readonly Attempt[], n: number, label: string | null): Attempt[] =>
  list.map((a) => (a.n === n ? { ...a, label } : a));

/** The misconception the student most recently fixed, if the classifier named one. */
export const lastLabel = (list: readonly Attempt[]): string | null =>
  [...list].reverse().find((a) => typeof a.label === "string")?.label ?? null;
