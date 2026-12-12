/**
 * What the tutor says, per misconception (SPEC section 2 step 3). Drafted by a maths-teacher pass on 10 Dec 2026.
 * Placeholders: {term} the student's wrong term, {prev} the line above, {side} "left" / "right".
 *
 * The Find it prompt is the same for every label: the classifier is still answering when it appears.
 * Label-specific wording starts at the first nudge, once the label is back.
 */
// @spec S-GUIDED

export interface Wording {
  nudge1: string;
  nudge2: string;
  fixPrompt: string;
  fixHint: string;
}

export const FIND_PROMPT = "Tap the term that went wrong on the line marked ✕.";
/** Said before every nudge: confirms the tapped term without naming the wrong one. */
export const WRONG_TAP = "That one is fine.";
export const SOLVED_FIX_PROMPT = "What should x equal?";
export const REWRITE_PROMPT = "Something on the line marked ✕ doesn't follow from {prev}. Rewrite it.";
/** The rewrite hint when no label fits: there is no single side to point at. */
export const REWRITE_HINT = "Each line must balance like the one above. Check both sides against {prev}.";
/**
 * G-NONE: the line above has no x left (3 = 5, 6 = 6) and the answer line is wrong. The rule, not the answer: the
 * student still has to decide whether {prev} is true or false.
 */
export const ANSWER_PROMPT = "{prev} has no x left in it. Is it true or false?";
// G-NONE rev 2 (Carson, 12 Dec 2026): a talk, not the rule up front. First true or false, then which x.
export const TRUTH_PLACEHOLDER = "true or false";
export const TRUTH_HINT = "Not quite. Work out each side of {prev} on its own: are they the same number?";
export const WHICH_PROMPT = { true: "{prev} is true, and there is no x in it. So which values of x make the equation true?", false: "{prev} is false, and there is no x in it. So which values of x make the equation true?" } as const;
export const WHICH_PLACEHOLDER = "type your answer";
export const WHICH_HINT = {
  true: "Not quite. Pick any x, say 1 or 10, and put it into the equation. Does it ever stop being true?",
  false: "Not quite. Pick any x, say 1 or 10, and put it into the equation. Does it ever come out true?",
} as const;

export const GENERIC: Wording = {
  nudge1: "Compare this line with {prev}. What changed?",
  nudge2: "Look on the {side} side of the = sign.",
  fixPrompt: "What should {term} be?",
  fixHint: "Each line must balance like the one above. Check that side against {prev}.",
};

export const WORDING: Record<string, Wording> = {
  "transpose-sign": {
    nudge1: "One term moved across the = sign. Find it.",
    nudge2: "Look on the {side} side. Did a term cross over from the other side?",
    fixPrompt: "{term} came across the = sign. What should it be now?",
    fixHint: "Moving a term means doing the opposite to both sides. What undoes it?",
  },
  "one-side-only": {
    nudge1: "Compare both sides with {prev}. Did both sides change?",
    nudge2: "One side is exactly the same as in {prev}. Look at the other one.",
    fixPrompt: "What should happen to the other side too?",
    fixHint: "An equation is a balance. Whatever you do to one side, do to the other.",
  },
  "distribute-first": {
    nudge1: "Compare this line with the bracket in {prev}.",
    nudge2: "Look at the terms that came out of the bracket.",
    fixPrompt: "{term} came out of the bracket. What should it be?",
    fixHint: "The number outside a bracket multiplies every term inside, not only the first.",
  },
  "minus-bracket": {
    nudge1: "Compare this line with the bracket in {prev}.",
    nudge2: "The bracket had a minus in front. Check each term that came out.",
    fixPrompt: "{term} came out of the bracket. What should it be?",
    fixHint: "A minus in front of a bracket changes the sign of every term inside.",
  },
  "combine-unlike": {
    nudge1: "Compare the {side} side with {prev}. Where did its terms go?",
    nudge2: "Look at the x-term. What was it made from?",
    fixPrompt: "What should the {side} side be?",
    fixHint: "An x-term and a plain number are different kinds. They can't join into one term.",
  },
  "divide-some-terms": {
    nudge1: "Every term should be divided by the same number. Check each one.",
    nudge2: "Look on the {side} side. Which term is the same as in {prev}?",
    fixPrompt: "{term} should have been divided too. What should it be?",
    fixHint: "Dividing an equation means dividing every term, on both sides, by the same number.",
  },
  "fraction-one-term": {
    nudge1: "Every term should be multiplied by the same number. Check each one.",
    nudge2: "Look for a term that was not a fraction in {prev}.",
    fixPrompt: "{term} should have been multiplied too. What should it be?",
    fixHint: "To clear a fraction, multiply every term on both sides, not only the fraction.",
  },
  "neg-coef-sign": {
    nudge1: "Put your answer back into {prev}. Does it work?",
    nudge2: "Look at the number x equals. Check its sign.",
    fixPrompt: SOLVED_FIX_PROMPT,
    fixHint: "A positive divided by a negative is negative. Check by multiplying back.",
  },
  // linear-misconceptions-1 (11 Dec 2026), Year 7 wording.
  "wrong-inverse-op": {
    nudge1: "Put your answer back into {prev}. Does it work?",
    nudge2: "3x means 3 times x. What undoes times?",
    fixPrompt: SOLVED_FIX_PROMPT,
    fixHint: "Undo times by dividing, and undo add by taking away.",
  },
  "divide-wrong-way": {
    nudge1: "Put your answer back into {prev}. Does it work?",
    nudge2: "When you divide, which number goes on top?",
    fixPrompt: SOLVED_FIX_PROMPT,
    fixHint: "If 3x = 12, then x = 12 ÷ 3, not 3 ÷ 12.",
  },
  "detached-minus": {
    nudge1: "Look at every minus sign in {prev}. Is each one still there?",
    nudge2: "Look on the {side} side. Check that term's sign.",
    fixPrompt: "{term} lost its sign. What should it be?",
    fixHint: "A minus sign belongs to the term after it. Keep it when you copy the term.",
  },
  miscopied: {
    nudge1: "Your method is right. Check each number against {prev}.",
    nudge2: "Look on the {side} side. Was it copied exactly?",
    fixPrompt: "Copy it again from {prev}. What should {term} be?",
    fixHint: "Copy each number from the line above exactly, then do the next step.",
  },
  // Always a rewrite (no single wrong term): only fixHint is shown.
  "equals-chain": {
    nudge1: "Count the = signs on the line marked ✕.",
    nudge2: "Each line is one equation, with one = sign.",
    fixPrompt: "Write this line as one equation.",
    fixHint: "One = per line. Put the next step on a new line.",
  },
  "arithmetic-slip": {
    nudge1: "Your method is right. Check each number against {prev}.",
    nudge2: "Look on the {side} side. Redo that sum.",
    fixPrompt: "Redo the sum. What should {term} be?",
    fixHint: "Your method is right. Work the sum out again, one step at a time.",
  },
};

export const wordingFor = (label: string | null | undefined): Wording => (label && WORDING[label]) || GENERIC;

/** A filled template: plain text, with {prev} and {term} kept as maths so the page can typeset them. */
export type Segment = { text: string } | { math: string };

export function fill(template: string, vars: { term: string; prev: string; side: string }): Segment[] {
  const out: Segment[] = [];
  for (const part of template.split(/(\{term\}|\{prev\}|\{side\})/)) {
    if (part === "{term}") out.push({ math: vars.term });
    else if (part === "{prev}") out.push({ math: vars.prev });
    else if (part === "{side}") out.push({ text: vars.side });
    else if (part) out.push({ text: part });
  }
  return out;
}

// ---------------------------------------------------------------- G-UNDO: a wrong-opposite row

/**
 * What the tutor asks when a row used the wrong opposite: what the term means, then "what undoes it?".
 * Never names the move (Carson, 12 Dec 2026). Maths pieces come back as segments so the page can typeset them.
 */
// @spec G-UNDO
export function movePrompt(aimed: string, why: "same-term" | "inverse" | "number", row: string): Segment[] {
  const m = (s: string): Segment => ({ math: s.replace(/−/g, "-") });
  const t = (s: string): Segment => ({ text: s });
  if (why === "same-term") {
    const part = (row.trim().split(/\s{2,}|\s(?=[+\-−×÷*/])/)[0] ?? row).trim();
    return [m(part), t(" adds another "), m(aimed), t(" instead of cancelling it. What do you do to both sides to cancel "), m(aimed), t("?")];
  }
  // G-ROW: a number undone with × or ÷, or with the wrong number (÷3 on +3, +1 where −9 needed +9).
  if (why === "number") {
    const signed = /^−/.test(aimed) ? aimed : `+${aimed}`;
    return [m(signed), t(" is on the x side. What do you do to both sides to cancel "), m(signed), t("?")];
  }
  if (!aimed) return [t("What one move, done to both sides, gives the line under it?")];
  const num = (n: string, neg: string) => (neg ? `(−${n})` : n);
  let r = /^(−?)(\d+)x$/.exec(aimed);
  if (r) return [m(aimed), t(" means "), m(`${num(r[2]!, r[1]!)} × x`), t(". What do you do to both sides to undo "), m(`× ${num(r[2]!, r[1]!)}`), t("?")];
  r = /^(−?)x\/(\d+)$/.exec(aimed);
  if (r) return [m(aimed), t(" means "), m(`x ÷ ${num(r[2]!, r[1]!)}`), t(". What do you do to both sides to undo "), m(`÷ ${num(r[2]!, r[1]!)}`), t("?")];
  r = /^(−?)\((\d+\/\d+)\)x$/.exec(aimed);
  if (r) return [m(aimed), t(" means "), m(`${num(r[2]!, r[1]!)} × x`), t(". What do you do to both sides to undo "), m(`× ${num(r[2]!, r[1]!)}`), t("?")];
  return [t("What do you do to both sides to undo "), m(aimed), t("?")];
}

/** After a wrong move: the rule, not the answer. */
export const moveHint = (why: "same-term" | "inverse" | "number"): string =>
  why !== "inverse"
    ? "Not quite. To cancel a term, do its opposite to both sides: the opposite of + is −, and of − is +."
    : "Not quite. Undo × by dividing and ÷ by multiplying, by the same number.";

/** Under the box where the student types. */
export const MOVE_PLACEHOLDER = "type the move";
/** How to type the operations (UX review, 12 Dec 2026: only / worked and nothing said so). */
export const KEYS_NOTE = "Type / for ÷ and * for ×.";
