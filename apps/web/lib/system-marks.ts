import { type Pair, type PairResult, gradePair } from "@mf/engine";
import { type LineMark, MOVE_WORDS, type Marking, NUMBER_WORDS, isOpLine, workingLines } from "./marks";

/** What the student sees after Submit on two equations (M11), in the same shape as one equation's marks. */

/** S-WHY for two equations: why a line can't be read, in plain words. */
export function whyUnreadablePair(line: string): string {
  const t = line.trim().toLowerCase();
  if (/^check\b/.test(t)) return "leave out the word check: write just the equation";
  if (isOpLine(t) || MOVE_WORDS.test(t) || /^\(?[12]\)\s*([+\-−–]|into)/.test(t)) return "write just the equation you get";
  if (NUMBER_WORDS.test(t)) return "write numbers as digits";
  if (/solu|infinit|\bnone\b|\bnothing\b/.test(t)) return "write x = and y =";
  if (/[a-wz]/.test(t)) return /[a-z]{2}/.test(t) ? "write just the equation, without words" : "this question uses x and y";
  if (!t.includes("=")) return "this line needs an = sign";
  if (t.split("=").length > 2) return "write one = sign on each line";
  return "can’t read this line";
}

const toMarking = (r: PairResult, lines: readonly string[]): Marking => {
  const unreadable = r.steps.flatMap((s, i) => (s.kind === "unclear" ? [i + 1] : []));
  if (unreadable.length)
    return { kind: "unreadable", lines: unreadable, noEquals: [], otherLetter: [], why: lines.map((l, i) => (unreadable.includes(i + 1) ? whyUnreadablePair(l) : null)) };
  const marks = r.steps.map((s): LineMark => (s.kind === "eq" && s.verdict === "ok" ? "correct" : s.kind === "eq" && s.followThrough ? "follow" : "mistake"));
  const state = r.firstWrong !== null ? "mistake" : r.missing.length ? "unfinished" : r.unsimplified.length ? "simplify" : "solved";
  return {
    kind: "marked",
    marks,
    gaps: lines.map(() => false),
    skipped: lines.map(() => 0),
    firstMistake: r.firstWrong,
    firstCrossed: r.firstWrong,
    solved: r.solved,
    state,
    tip: null,
    needs: r.missing[0] ?? r.unsimplified[0] ?? "x",
  };
};

// @spec SOE-MARK
export function markPair(pair: Pair, rawLines: readonly string[]): Marking {
  const lines = workingLines(rawLines);
  return toMarking(gradePair(pair, lines), lines);
}

/** Submit is on once both letters have a value, or when the last line can't be read, so the student hears what to fix. */
// @spec SOE-SCREEN
export function canSubmitPair(pair: Pair, rawLines: readonly (string | undefined)[]): boolean {
  const lines = workingLines(rawLines.map((l) => l ?? ""));
  if (lines.length === 0) return false;
  const r = gradePair(pair, lines);
  return r.missing.length === 0 || r.steps.at(-1)!.kind === "unclear";
}

/** The sentence under the working after Submit. */
export function pairNote(m: Extract<Marking, { kind: "marked" }>): string {
  if (m.firstMistake !== null) return `Line ${m.firstMistake} isn’t right yet. Click it to change it, then submit again.`;
  if (m.state === "simplify") return `Every line is right. Now simplify ${m.needs}.`;
  if (m.state === "unfinished") return `Every line is right. Now find ${m.needs}.`;
  return "";
}
