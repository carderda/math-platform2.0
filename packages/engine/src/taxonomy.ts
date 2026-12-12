/**
 * Misconception taxonomy for one-variable linear equations.
 *
 * Ids are permanent: never renamed, reused or split. A misconception that turns out to be two gets two
 * new ids and the old one is retired (kept here, marked `retired`), so counts gathered under an id never
 * silently change meaning. Bump TAXONOMY_VERSION on any change.
 */
export const TAXONOMY_VERSION = "linear-misconceptions-1";

export interface MisconceptionDef {
  /** Short teacher-facing name. */
  readonly name: string;
  /** Precise enough to sort a new wrong line into this entry or out of it. */
  readonly about: string;
  readonly retired?: boolean;
}

const def = (name: string, about: string): MisconceptionDef => ({ name, about });

export const MISCONCEPTIONS = {
  "transpose-sign": def("sign not flipped moving a term", "A term moved across = keeps its sign (4x + 7 = 2x + 19 → 4x = 2x + 19 + 7)."),
  "one-side-only": def("operation on one side only", "An operation is applied to one side of the equation and not the other (7x + 3 = 2x + 18 → 7x + 3 = 18)."),
  "distribute-first": def("only first term multiplied", "A multiplier is applied to the first term inside a bracket only (3(x + 4) → 3x + 4)."),
  "minus-bracket": def("minus not carried through bracket", "A leading minus on a bracket is applied to the first term only (10 − (x − 3) → 10 − x − 3)."),
  "combine-unlike": def("unlike terms combined", "A constant is combined with an x-term (4x + 3 → 7x)."),
  "divide-some-terms": def("only some terms divided", "A common factor is divided out of some terms but not all (4x + 12 = 28 → x + 12 = 7)."),
  "fraction-one-term": def("only fractions multiplied when clearing", "Clearing fractions multiplies the fractional terms only, leaving other terms unscaled ((2x)/3 + 4 = 10 → 2x + 4 = 30)."),
  "neg-coef-sign": def("sign lost dividing by negative", "Dividing by a negative coefficient gives the answer with the wrong sign (−3x = 15 → x = 5)."),
  // Added in linear-misconceptions-1 (Carson, 11 Dec 2026), Year 7 focus.
  "wrong-inverse-op": def("wrong inverse operation", "An operation is undone with the wrong opposite: a coefficient is subtracted instead of divided (3x = 12 → x = 12 − 3), or a number added or subtracted is undone by dividing or multiplying (x + 4 = 12 → x = 12 ÷ 4)."),
  "divide-wrong-way": def("divided the wrong way round", "Finding x from ax = b puts the coefficient on top: 3x = 12 → x = 3/12 (should be 12/3)."),
  "detached-minus": def("minus sign dropped from a term", "A term loses the minus in front of it when the line is rewritten, without being moved across = (7 − 2x = 1 → 7 + 2x = 1, or −2x = −6 → 2x = −6). Not the same as neg-coef-sign, which is only the final division."),
  "equals-chain": def("equals used as 'gives'", "Steps are chained with = as a running calculation, so the line is not a true equation (2x + 3 = 11 → 2x + 3 = 11 − 3 = 8)."),
} as const satisfies Record<string, MisconceptionDef>;

export type MisconceptionId = keyof typeof MISCONCEPTIONS;
export const MISCONCEPTION_IDS = Object.keys(MISCONCEPTIONS) as MisconceptionId[];

/** Right method, wrong arithmetic. A valid label, but not a misconception. */
export const ARITHMETIC_SLIP = "arithmetic-slip" as const;

/** Labels an item can carry in the benchmark and that a classifier may output. */
/** The wrong line fits no label: said plainly rather than forced into one (Carson, 11 Dec 2026). */
export const NO_MATCH = "no-match" as const;
/** A number or term copied down wrong, with no calculation behind it. Not a misconception (Carson, 11 Dec 2026). */
export const MISCOPIED = "miscopied" as const;
export type Label = MisconceptionId | typeof ARITHMETIC_SLIP | typeof MISCOPIED | typeof NO_MATCH | "correct" | "unclear";

export const isMisconceptionId = (s: string): s is MisconceptionId => s in MISCONCEPTIONS;
