/**
 * What the teacher reads for each diagnosis: a plain-words name and one line saying what the student did
 * (layout 2, "plain words", Carson 10 Dec 2026). Ids come from the taxonomy (linear-misconceptions-1).
 */
// @spec SOE-RENAME
export const TEACHER_WORDING: Record<string, { name: string; did: string }> = {
  "transpose-sign": { name: "Moved a term, kept its sign", did: "Moved a term across the = and kept its sign." },
  "one-side-only": { name: "Changed one side only", did: "Did something to one side of the = and not the other." },
  "distribute-first": { name: "Multiplied only the first term", did: "Multiplied the first term in the bracket but not the rest." },
  "minus-bracket": { name: "Minus only hit the first term", did: "Took the minus to the first term in the bracket only." },
  "combine-unlike": { name: "Joined unlike terms", did: "Added a letter term and a number as if they were the same kind." },
  "divide-some-terms": { name: "Divided only some terms", did: "Divided some terms by the common factor but not all of them." },
  "fraction-one-term": { name: "Cleared only the fractions", did: "Multiplied the fraction terms to clear them but not the other terms." },
  "neg-coef-sign": { name: "Lost the sign dividing by a negative", did: "Divided by a negative number and kept the answer positive." },
  "wrong-inverse-op": { name: "Undid it the wrong way", did: "Used the wrong opposite, e.g. took away the 3 in 3x instead of dividing by it." },
  "divide-wrong-way": { name: "Divided the wrong way round", did: "Put the number in front of x on top, e.g. 3x = 12 gave 3/12." },
  "detached-minus": { name: "Dropped a minus sign", did: "A term lost its minus when the line was rewritten." },
  "equals-chain": { name: "Used = as 'gives'", did: "Chained steps with = signs, so the line isn't a true equation." },
  "arithmetic-slip": { name: "Arithmetic slip", did: "Right method, wrong sum." },
  // @spec T-MISCOPY
  miscopied: { name: "Miscopied a number", did: "Wrote a number down differently from the line above." },
  // @spec T-NOMATCH
  "no-match": { name: "Didn't match a known mistake", did: "The tool can't explain this line. Worth a look yourself." },
};
export const UNNAMED = { name: "Not named yet", did: "The classifier hasn't named this one (it runs at Submit, once an API key is set)." };
export const teacherWording = (label: string | null | undefined) => (label && TEACHER_WORDING[label]) || UNNAMED;
