import { letterOf } from "@mf/engine";

/**
 * The teacher's view of a class working through one worksheet (SPEC section 4, layout 2).
 * Pure: every student, simulated or a real tab, is reduced to a `StudentView`; the summaries below are what
 * the teacher page draws. No line-level "where they are": students are placed by question (T-STUCK rev 1).
 */

/** A slip a student made: the line before it and the wrong line, with its diagnosis. */
export interface Slip {
  /** 0-based question on the worksheet. */
  q: number;
  /** 1-based working line that went wrong. */
  line: number;
  prev: string;
  /** What the wrong line should say given the both-sides rows above it, when there are rows (G-MOVE). */
  ref?: string;
  wrong: string;
  /** Misconception id, "arithmetic-slip", or null while nobody has named it. */
  label: string | null;
  /** Where the label came from: the generator's injected bug (simulated students), or the live classifier. */
  source: "injected" | "live" | "none";
  /** ms when the wrong line was written. */
  at: number;
  /** ms when it was fixed; null while open. */
  fixedAt: number | null;
  /** The student submitted with it (real tabs): it was marked, so it stays on the board after a fix even unnamed. */
  submitted?: boolean;
}

/** A marked Submit as the teacher sees it (S-ATTEMPTS): the lines and which one went wrong first. */
export interface AttemptView {
  /** 0-based question. */
  q: number;
  n: number;
  lines: string[];
  /** 1-based; null when the attempt had no mistake. */
  firstMistake: number | null;
  solved?: boolean;
}

export type HelpStep = "sent" | "find" | "fix" | "fixed";
export interface Help {
  at: number;
  step: HelpStep;
  /** What the student has done in the tutor so far, oldest first, in plain words. */
  log: string[];
}

export interface StudentView {
  id: string;
  name: string;
  kind: "sim" | "tab";
  /** 0-based question they're on; equal to the number of questions once finished. */
  q: number;
  /** ms when they started this question. */
  qSince: number;
  /** Working so far on this question. */
  lines: string[];
  /** The unfixed slip on this question, if any. */
  open: Slip | null;
  /** Every slip on the worksheet, fixed or not. */
  slips: Slip[];
  help: Help | null;
  /** Every marked attempt on the worksheet, oldest first (real tabs only). */
  attempts?: AttemptView[];
  /** Earlier tutor sessions' logs, oldest first (real tabs only); `help` is the current one. */
  pastHelp?: { q: number; log: string[] }[];
  /** In the tutor right now, whoever opened it (real tabs open it themselves on Submit). */
  inTutor?: boolean;
  /** Simulated students' handwriting seed. */
  inkSeed?: number;
}

/** The letter a line is in: its question's, or its own when a student joined from a link in another letter. */
// @spec V-SCREENS
export function lineLetter(problem: string, text: string): string {
  const own = letterOf(problem);
  if (!/[a-z]/i.test(text) || new RegExp(`(?<![a-z'’])${own}(?![a-z])`, "i").test(text)) return own;
  try {
    return letterOf(text);
  } catch {
    return own; // an answer in words
  }
}

/** A student is stuck once an unfixed slip is older than this. */
export const STUCK_MS = 90_000;

export interface QuestionRow {
  q: number;
  problem: string;
  /** Students working on this question now. */
  on: StudentView[];
  /** Share of the class past this question (0..1). */
  finished: number;
  /** Share of the class on this question with an unfixed slip (0..1). */
  slipping: number;
  stuck: StudentView[];
  slipped: StudentView[];
}

// @spec T-STUCK
export function questionRows(problems: readonly string[], students: readonly StudentView[], now: number): QuestionRow[] {
  const n = Math.max(1, students.length);
  return problems.map((problem, q) => {
    const on = students.filter((s) => s.q === q);
    const slipped = on.filter((s) => s.open);
    return {
      q,
      problem,
      on,
      finished: students.filter((s) => s.q > q).length / n,
      slipping: slipped.length / n,
      stuck: slipped.filter((s) => now - s.open!.at >= STUCK_MS).sort((a, b) => a.open!.at - b.open!.at),
      slipped,
    };
  });
}

export interface Counts {
  working: number;
  finished: number;
  needYou: number;
}
export const counts = (problems: readonly string[], students: readonly StudentView[]): Counts => ({
  working: students.filter((s) => s.q < problems.length).length,
  finished: students.filter((s) => s.q >= problems.length).length,
  needYou: students.filter((s) => s.open).length,
});

/**
 * "Go and see": every student with an unfixed slip, longest on it first (T-ATTN rev 1). A slip the tool
 * couldn't explain (no-match) goes to the top: the tutor can only give generic help there (T-NOMATCH).
 */
// @spec T-ATTN
export const needsYou = (students: readonly StudentView[]): StudentView[] => {
  const unexplained = (s: StudentView) => (s.open!.label === "no-match" ? 0 : 1);
  return students.filter((s) => s.open).sort((a, b) => unexplained(a) - unexplained(b) || a.open!.at - b.open!.at);
};

export interface MistakeGroup {
  label: string | null;
  /** Students who made it, each once. */
  students: StudentView[];
  /** Questions it happened on, ascending. */
  questions: number[];
  /** One slip to show: an open one if any (latest first), otherwise the most recent. */
  example: Slip;
  /** Student id → number of questions they made it on (≥ 2 is the repeat flag). */
  repeats: Record<string, number>;
  /** Students who still have it open: who Help all reaches. */
  open: StudentView[];
}

/** 3B rev 1: grouped by misconception across the whole worksheet, biggest first. */
// @spec T-MISTAKES
export function mistakeGroups(students: readonly StudentView[]): MistakeGroup[] {
  const by = new Map<string, { label: string | null; slips: { s: StudentView; slip: Slip }[] }>();
  for (const s of students)
    for (const slip of s.slips) {
      const k = slip.label ?? "";
      if (!by.has(k)) by.set(k, { label: slip.label, slips: [] });
      by.get(k)!.slips.push({ s, slip });
    }
  const groups: MistakeGroup[] = [...by.values()].map(({ label, slips }) => {
    const seen = new Map<string, StudentView>();
    const repeats: Record<string, number> = {};
    const qsBy: Record<string, Set<number>> = {};
    for (const { s, slip } of slips) {
      seen.set(s.id, s);
      (qsBy[s.id] ??= new Set()).add(slip.q);
    }
    for (const [id, qs] of Object.entries(qsBy)) repeats[id] = qs.size;
    const open = slips.filter(({ s, slip }) => s.open === slip || (s.open && s.open.q === slip.q && s.open.at === slip.at));
    const pickFrom = open.length ? open : slips;
    const example = [...pickFrom].sort((a, b) => b.slip.at - a.slip.at)[0]!.slip;
    return {
      label,
      students: [...seen.values()],
      questions: [...new Set(slips.map(({ slip }) => slip.q))].sort((a, b) => a - b),
      example,
      repeats,
      open: [...new Map(open.map(({ s }) => [s.id, s])).values()],
    };
  });
  // Biggest first; unnamed slips last.
  return groups.sort((a, b) => (a.label === null ? 1 : 0) - (b.label === null ? 1 : 0) || b.students.length - a.students.length);
}

/** "4:10" */
export const clock = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
