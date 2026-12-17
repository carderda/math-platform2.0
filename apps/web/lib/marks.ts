import { type StepState, type StepTip, type WrongOp, conclusionOf, gradeSteps, isSolvedForm, nameLetter, parseEquation, parseOpRow, swapLetter } from "@mf/engine";

/**
 * What the student sees beside one working line after Submit. Equation lines: correct / mistake / follow.
 * Both-sides rows (SPEC 2a): a small tick, a tick with EXTRA MOVE, or a small ✕ with its reason.
 */
export type LineMark = "correct" | "mistake" | "follow" | "op-ok" | "op-extra" | "op-one-side" | "op-mismatch" | "op-invalid" | "op-wrong-op";

export type Marking =
  /**
   * Some lines can't be read: nothing is marked; the student fixes these (1-based, blank lines removed) and submits
   * again. `noEquals` is the subset that is only missing an "=" sign, so the note can say so.
   */
  | { kind: "unreadable"; lines: number[]; noEquals: number[]; otherLetter: number[]; /** Per line: why it can't be read, in plain words (S-WHY); null for a readable line. */ why: (string | null)[] }
  | {
      kind: "marked";
      marks: LineMark[];
      /** Per line: right, but a move on both sides has no row before it (G-MOVE). */
      gaps: boolean[];
      /** Per line: for a gap, how many moves it skipped (0 otherwise). */
      skipped: number[];
      /** First line that doesn't follow from the line before it (1-based), or null. */
      firstMistake: number | null;
      /** First line crossed on screen: that line, or a wrong-opposite row above it (G-ONE); what the classifier labels. */
      firstCrossed: number | null;
      /** For each wrong-opposite row: the term it aimed at ("3x"), why it's wrong, and the move that undoes it ("÷ 3"); else null. */
      wrongRows?: ({ aimed: string; why: WrongOp; undo: string } | null)[];
      /** Every line right, every move shown, and the last line is x = a number in simplest form. */
      solved: boolean;
      state: StepState;
      tip: StepTip | null;
      /** When not finished: the missing last line is x = a number, or the answer in words (G-NONE). */
      needs: "x" | "y" | "words";
    };

/** Blank lines are not working lines. */
export const workingLines = (lines: readonly string[]): string[] => lines.map((l) => l.trim()).filter((l) => l.length > 0);

/** A both-sides row (no "=", one or two operation parts). */
export const isOpLine = (line: string): boolean => parseOpRow(line) !== null;

/**
 * G-UNFINISHED rev 2: can the working be submitted with this as its last line? Only an answer (x = number,
 * number = x, no solution, all x), or a line that can't be read so the student hears what to fix. Unfinished
 * work is never marked by the student's own Submit, and nothing says "not finished".
 */
// @spec G-UNFINISHED
export function canSubmitAfter(lines: readonly (string | undefined)[]): boolean {
  const ls = lines.map((l) => l?.trim() ?? "").filter(Boolean);
  const t = ls.at(-1);
  if (!t) return false;
  if (conclusionOf(t)) return true;
  if (isOpLine(t)) return false;
  try {
    const eq = parseEquation(t);
    if (isSolvedForm(eq) || isSolvedForm({ lhs: eq.rhs, rhs: eq.lhs })) return true;
    // rev 3: a check after the answer (6(5) + 3 = 5(5) + 8): numbers only, with an answer line somewhere above it.
    return eq.lhs.a.isZero() && eq.rhs.a.isZero() && ls.slice(0, -1).some((l) => canSubmitAfter([l]) && !isOpLine(l));
  } catch {
    return true;
  }
}

/** The equation a line follows from: the nearest equation line above it (rows skipped), or the problem. */
export function previousEquation(problem: string, rawLines: readonly string[], n: number): string {
  const lines = workingLines(rawLines);
  for (let i = n - 2; i >= 0; i--) if (lines[i]!.includes("=")) return lines[i]!;
  return problem;
}


/**
 * Turns the step grader's verdicts into the marks of SPEC sections 2 and 2a:
 * a line that doesn't follow from the equation before it is a mistake (the first one, any later one, and a right
 * value reached by a wrong step); a valid step from the student's own wrong line is follow-through; both-sides
 * rows are marked on their own. Problem and lines are in x; `letter` is what the student sees, for the reasons.
 */
// @spec S-COLOURS
export function markWorking(problem: string, rawLines: readonly string[], letter = "x"): Marking {
  const lines = workingLines(rawLines);
  const g = gradeSteps(problem, lines);
  const unreadable = g.steps.flatMap((s, i) => (s.kind === "unclear" ? [i + 1] : []));
  if (unreadable.length)
    return {
      kind: "unreadable",
      lines: unreadable,
      noEquals: unreadable.filter((n) => !lines[n - 1]!.includes("=") && !/^[+\-−–—×·*÷/]/.test(lines[n - 1]!)),
      otherLetter: unreadable.filter((n) => /[a-wyz]/i.test(lines[n - 1]!)),
      why: lines.map((l, i) => (unreadable.includes(i + 1) ? whyUnreadable(l, letter) : null)),
    };
  const marks = g.steps.map((s): LineMark => {
    if (s.kind === "op") return s.verdict === "ok" ? (s.extra ? "op-extra" : "op-ok") : (`op-${s.verdict}` as LineMark);
    if (s.kind === "eq") return s.verdict === "wrong" ? "mistake" : s.followThrough ? "follow" : "correct";
    return "mistake"; // unreachable: unclear lines return above
  });
  const gaps = g.steps.map((s) => s.kind === "eq" && s.gap);
  const skipped = g.steps.map((s) => (s.kind === "eq" ? s.skipped : 0));
  const wrongRows = g.steps.map((s) => (s.kind === "op" && s.undo && s.wrongOp && s.aimed ? { aimed: s.aimed, why: s.wrongOp, undo: s.undo } : null));
  return { kind: "marked", marks, gaps, skipped, wrongRows, firstMistake: g.firstMistake, firstCrossed: g.firstWrong, solved: g.state === "solved", state: g.state, tip: g.tip, needs: g.needs };
}

const TIMES = "use × or * for times, e.g. ×2 ×2";
export const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|third|quarter)\b/i;
export const MOVE_WORDS = /\b(add|plus|subtract|minus|take|times|multiply|multiplied|divide|divided|over)\b/i;

/**
 * S-WHY: why a line can't be read, in plain words, so the student knows what to change. The order matters:
 * the most specific reason first (a move in words also has letters other than x).
 */
// @spec S-WHY
/**
 * G-UNFINISHED rev 4 (round 3): the note after the tutor fixes a line. When the fix already left an answer last, the
 * working is complete, so it says to submit, not to carry on (no verdict: Submit marks it).
 */
// @spec G-UNFINISHED
export const fixedNote = (lines: readonly (string | undefined)[]): string =>
  canSubmitAfter(lines) ? "Fixed. Submit when you're ready." : "Fixed. Carry on from here.";

/**
 * Whether a line or an answer (in x) uses another letter for the variable: "4y", "y = 2", "all y". The a and i of an
 * ordinary sentence don't count: they do only when there are no words, or when the words are an answer about them.
 */
// @spec V-SCREENS
export function wrongLetter(text: string): boolean {
  const runs = text.toLowerCase().match(/(?<![a-z'’])[a-z]+/g) ?? [];
  const words = runs.some((r) => r.length > 1);
  return runs.some((r) => r.length === 1 && r !== "x" && (!/[ai]/.test(r) || !words || conclusionOf(swapLetter(text, r)) !== null));
}

export function whyUnreadable(line: string, letter = "x"): string {
  const t = line.trim().toLowerCase();
  const typed = swapLetter(t, letter);
  if (letter !== "x") {
    // V-SCREENS: an x between two amounts, or in front of one, means times in a question about another letter.
    const amount = `(?:${letter}(?![a-z])|\\(|\\d+(?![\\d.x]))`;
    if (new RegExp(`(?:\\d|\\)|(?<![a-z])${letter})\\s*x\\s*${amount}`).test(typed) || (!t.includes("=") && /(^|\s)x\s?\d+(?![\d.x])/.test(typed))) return TIMES;
    if (wrongLetter(line)) return `This question uses ${letter}.`;
  }
  // G-NONE rev 3: a bare verdict is not an answer; ask the question it leaves open, never give the answer.
  if (/^(it'?s )?(true|false|not true)\.?$/.test(t)) return nameLetter("true or false is not an answer: which values of x work?", letter);
  if (/^check\b/.test(t)) return "leave out the word check: write just the equation";
  if (/solu|infinit|\ball\b|\bevery\b|\bany\b|\bnone\b|\bnever\b|\bnothing\b|identity/.test(t)) return nameLetter("write no solution or all x", letter);
  if (MOVE_WORDS.test(t)) return "write the move as symbols, e.g. ÷4 ÷4";
  if (NUMBER_WORDS.test(t)) return "write numbers as digits";
  if (!t.includes("=") && /(^|\s)x\s?\d/.test(t)) return TIMES;
  if (/[a-wyz]/i.test(t)) return letter === "x" ? "use x for the unknown" : "write just the equation, without words";
  if (!t.includes("=") && !/^[+\-−–—×·*÷/]/.test(t)) return "this line needs an = sign";
  return "can’t read this line";
}
