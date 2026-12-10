/**
 * What the teacher reads for each diagnosis: a plain-words name and one line saying what the student did
 * (layout 2, "plain words", Carson 10 Dec 2026). Ids come from the taxonomy (linear-misconceptions-0).
 */
export const TEACHER_WORDING: Record<string, { name: string; did: string }> = {
  "transpose-sign": { name: "Didn't flip the sign", did: "Moved a term across the = and kept its sign." },
  "one-side-only": { name: "Changed one side only", did: "Did something to one side of the = and not the other." },
  "distribute-first": { name: "Bracket: first term only", did: "Multiplied the first term in the bracket but not the rest." },
  "minus-bracket": { name: "Minus not carried into the bracket", did: "Took the minus to the first term in the bracket only." },
  "combine-unlike": { name: "Joined x and a number", did: "Added an x-term and a number as if they were the same kind." },
  "divide-some-terms": { name: "Divided only some terms", did: "Divided some terms by the common factor but not all of them." },
  "fraction-one-term": { name: "Cleared only the fractions", did: "Multiplied the fraction terms to clear them but not the other terms." },
  "neg-coef-sign": { name: "Lost the sign dividing by a negative", did: "Divided by a negative number and kept the answer positive." },
  "arithmetic-slip": { name: "Arithmetic slip", did: "Right method, wrong sum." },
};
export const UNNAMED = { name: "Not named yet", did: "The classifier hasn't named this one (it runs at Submit, once an API key is set)." };
export const teacherWording = (label: string | null | undefined) => (label && TEACHER_WORDING[label]) || UNNAMED;
