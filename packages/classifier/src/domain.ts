// @spec C-DOMAIN
/**
 * What the classifier and the eval need from a maths domain. The engine for linear equations is one
 * implementation (`linearDomain`); a second domain (M6) plugs in here without touching the classifier.
 */

/** One label the classifier may answer with (a misconception, or a non-misconception such as an arithmetic slip). */
export interface LabelDef {
  /** Permanent id, e.g. "transpose-sign". */
  readonly id: string;
  /** Short teacher-facing name. */
  readonly name: string;
  /** Precise enough to sort a wrong line into this label or out of it. */
  readonly about: string;
  /** False for labels that are not misconceptions (an arithmetic slip). */
  readonly misconception: boolean;
}

/** A student's worked solution: the problem and their lines, top to bottom. */
export interface Working {
  readonly problem: string;
  readonly steps: readonly string[];
}

/** A working with its true label (benchmark or simulator). `label` is "correct" for a correct working. */
export interface LabeledWorking extends Working {
  readonly id: string;
  readonly label: string;
}

/** What the deterministic checker established about a working. */
export interface CheckFacts {
  /** 1-based line number of the first wrong line, or null if no line is wrong. */
  readonly firstWrongLine: number | null;
  /** The line before the first wrong line (the problem itself for line 1). */
  readonly previousLine: string | null;
  readonly wrongLine: string | null;
  /** The single term of the wrong line that differs, if one can be pinned down. */
  readonly wrongTerm: { readonly text: string; readonly correctedLine: string } | null;
  /** The working reaches the right answer with no wrong line. */
  readonly correct: boolean;
  /** A label the checker settles by rule (equals-chain, a wrong-opposite row), so the classifier is not asked. */
  readonly ruleLabel?: string;
}

export interface Domain {
  readonly id: string;
  /** Bumped whenever a label changes; stored with every recording and report. */
  readonly taxonomyVersion: string;
  /** Every label the classifier may answer with on a wrong working. */
  readonly labels: readonly LabelDef[];
  /** A one-line description of the kind of problem, for the prompt. */
  readonly topic: string;
  check(w: Working): CheckFacts;
  /** Seeded, verified labeled wrong workings from a buggy-procedure simulator. */
  simulate(opts: { seed: number; perLabel: number }): LabeledWorking[];
}
