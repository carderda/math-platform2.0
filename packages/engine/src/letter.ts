import { ParseError } from "./parse";

/**
 * Any letter a-z can be the variable (V-LETTER). The grader's rules are all written for x, so a question's letter is
 * swapped with x on the way in and swapped back on the way out; nothing in between knows about other letters.
 *
 * It is a swap, not a replacement: in a question about y, a typed x becomes y, which the x-only rules can't read, so
 * a line in the wrong letter is refused exactly as "2y = 12" always was in a question about x. One letter stands in
 * for one letter, so positions in a line (term spans, fades) are the same on both sides.
 */

/** A run of letters that isn't the tail of a contraction: "y", "no", "solution"; not the s of "it's". */
const RUN = /(?<!['’a-z])[a-z]+/gi;

/** The one letter a question uses, lower case; x when it has none (3 = 5). Throws ParseError when it uses two. */
// @spec V-LETTER
export function letterOf(problem: string): string {
  const seen = new Set(problem.toLowerCase().match(/[a-z]/g));
  if (seen.size > 1) throw new ParseError("Two letters, so there's no single answer. Use one.");
  return [...seen][0] ?? "x";
}

/** Swaps `letter` and x wherever they stand as variables, never inside a word. Doing it twice undoes it. */
// @spec V-LETTER
export function swapLetter(text: string, letter: string): string {
  if (letter === "x") return text;
  const pair: Record<string, string> = { x: letter, X: letter.toUpperCase(), [letter]: "x", [letter.toUpperCase()]: "X" };
  return text.replace(RUN, (run) => ([...run].every((c) => c in pair) ? [...run].map((c) => pair[c]!).join("") : run));
}

/**
 * A sentence of ours, written about x, said about `letter`: "Pick any x" → "Pick any a". One way only, so the "a" in
 * our own words is never taken for the variable. `as` is what to write for it, when that isn't the letter itself.
 */
export function nameLetter(sentence: string, letter: string, as = letter): string {
  if (letter === "x") return sentence;
  const article = "aefhilmnorsx".includes(letter) ? "n" : "";
  return sentence.replace(/\b([Aa])n x(?![a-z])/g, `$1${article} x`).replace(/(?<![a-z'’])x(?![a-z])/gi, as);
}
