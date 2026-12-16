import {
  type Bug,
  type Family,
  type Problem,
  checkSolution,
  inferOpRows,
  makeProblem,
  makeRng,
  parseEquation,
  renderEq,
  runProcedure,
  simulateWrong,
  swapLetter,
} from "@mf/engine";
import type { Help, HelpStep, Slip, StudentView } from "./classroom";

/**
 * The simulated class (SPEC 4, T-CLASS): about 24 students on one shared 3-question worksheet, each carrying at
 * most one misconception, replaying their working line by line on a timer. Everything is a pure function of the
 * seed and the clock, so the teacher page can redraw it every second and a Help changes only what comes after it.
 *
 * Diagnosis: until the classifier's answers are recorded (needs the API key), a simulated student's slip is
 * labelled with the bug the generator injected (`source: "injected"`), as SPEC 4 allows.
 */

export interface Worksheet {
  id: string;
  title: string;
  problems: string[];
}
export interface SimWorksheet extends Worksheet {
  /** The letter its questions are in. */
  letter: string;
  parsed: Problem[];
  correct: string[][];
}

const FAMILIES: readonly Family[] = ["both", "bracket", "minusBracket"];

/**
 * T-ROWS: the working as a real student writes it, with the both-sides row before each line a move gives (G-MOVE).
 * The slip gets no row (the student's move there is the mistake); `bugLine` is renumbered to match.
 */
// @spec T-ROWS
export function withRows(problem: string, lines: readonly string[], bugLine: number | null): { lines: string[]; bugLine: number | null } {
  const out: string[] = [];
  let bug: number | null = null;
  let above = problem;
  for (const [i, line] of lines.entries()) {
    if (i + 1 !== bugLine) {
      try {
        out.push(...(inferOpRows(parseEquation(above), parseEquation(line)) ?? []));
      } catch {
        // a line that can't be read gets no row
      }
    }
    out.push(line);
    if (i + 1 === bugLine) bug = out.length;
    above = line;
  }
  return { lines: out, bugLine: bug };
}

/** The worksheet everyone works on: one "both sides" question, one bracket, one minus-bracket. */
// @spec T-CLASS
export function makeWorksheet(seed = 2026, letter = "x"): SimWorksheet {
  const rng = makeRng(seed);
  const parsed: Problem[] = [];
  const correct: string[][] = [];
  for (const family of FAMILIES) {
    for (let tries = 0; tries < 500; tries++) {
      const got = makeProblem(family, rng);
      if (!got || Math.abs(got.x0) > 9) continue;
      const run = runProcedure(got.problem);
      if (!run || run.lines.length < 3 || run.lines.length > 5) continue;
      if (!checkSolution(renderEq(got.problem.eq), run.lines).correct) continue;
      parsed.push(got.problem);
      correct.push(withRows(renderEq(got.problem.eq), run.lines, null).lines);
      break;
    }
  }
  if (parsed.length !== FAMILIES.length) throw new Error("worksheet: generator found no problem");
  return { id: `ws-${seed}`, title: "Linear equations worksheet", letter, problems: parsed.map((p) => swapLetter(renderEq(p.eq), letter)), parsed, correct: correct.map((ls) => ls.map((l) => swapLetter(l, letter))) };
}

export const NAMES = [
  "Ava", "Ben", "Chloe", "Dev", "Eli", "Finn", "Grace", "Hana", "Ivo", "Jo", "Kai", "Lu",
  "Mo", "Ned", "Oli", "Pia", "Ray", "Sam", "Tia", "Uma", "Vic", "Wes", "Xia", "Zed",
] as const;

/** How often each misconception turns up in the class (weights). */
const BUGS: readonly [Bug, number][] = [
  ["transpose-sign", 4],
  ["distribute-first", 3],
  ["combine-unlike", 2],
  ["minus-bracket", 2],
  ["neg-coef-sign", 2],
  ["one-side-only", 1],
];

interface QPlan {
  lines: string[];
  /** 1-based wrong line, or null for a clean run. */
  bugLine: number | null;
  label: Bug | null;
}
export interface Profile {
  id: string;
  name: string;
  /** ms per line. */
  pace: number;
  /** ms after the lesson starts that they write their first line. */
  start: number;
  /** ms from the slip until they fix it on their own; null = stuck until the teacher helps. */
  selfFix: number | null;
  plans: QPlan[];
  inkSeed: number;
}

const weighted = (rng: ReturnType<typeof makeRng>): Bug => {
  const total = BUGS.reduce((a, [, w]) => a + w, 0);
  let r = rng.next() * total;
  for (const [b, w] of BUGS) if ((r -= w) < 0) return b;
  return BUGS[0]![0];
};

/** A wrong run the checker flags at exactly the injected line, or null. */
function wrongRun(ws: SimWorksheet, q: number, bug: Bug, seed: number): QPlan | null {
  for (let i = 0; i < 6; i++) {
    const run = simulateWrong(ws.parsed[q]!, bug, makeRng(seed + i * 7919));
    if (!run || run.bugLine === null || run.lines.length > 6) continue;
    const problem = renderEq(ws.parsed[q]!.eq);
    const shown = withRows(problem, run.lines, run.bugLine);
    if (checkSolution(problem, shown.lines).firstWrongLine !== shown.bugLine) continue;
    return { lines: shown.lines.map((l) => swapLetter(l, ws.letter)), bugLine: shown.bugLine, label: bug };
  }
  return null;
}

// @spec T-CLASS
export function makeRoster(ws: SimWorksheet, seed = 7, size = 24): Profile[] {
  const rng = makeRng(seed);
  return NAMES.slice(0, size).map((name, i) => {
    const clean = (q: number): QPlan => ({ lines: ws.correct[q]!, bugLine: null, label: null });
    const plans = ws.problems.map((_, q) => clean(q));
    if (!rng.chance(0.3)) {
      const bug = weighted(rng);
      let first = true;
      for (let q = 0; q < plans.length; q++) {
        const wrong = wrongRun(ws, q, bug, seed * 1009 + i * 97 + q);
        if (!wrong) continue;
        if (first || rng.chance(0.5)) plans[q] = wrong; // the first chance always; a repeat half the time
        first = false;
      }
    }
    return {
      id: `sim-${i}`,
      name,
      pace: rng.int(18, 36) * 1000,
      start: rng.int(0, 20) * 1000,
      selfFix: rng.chance(0.5) ? null : rng.int(40, 90) * 1000,
      plans,
      inkSeed: 1000 + i,
    };
  });
}

/** How long a helped simulated student takes in the tutor, and what the teacher sees meanwhile. */
export const HELP_MS = 12_000;
const HELP_STEPS: readonly [number, HelpStep, string][] = [
  [0, "sent", "Opened the tutor"],
  [3_000, "find", "Tapped the wrong term"],
  [7_000, "fix", "Picked the right fix"],
  [HELP_MS, "fixed", "Fixed the line, carrying on"],
];
function helpAt(at: number, t: number): Help {
  const done = HELP_STEPS.filter(([d]) => t - at >= d);
  return { at, step: done[done.length - 1]![1], log: done.map(([, , say]) => say) };
}

/**
 * Where a simulated student is at `t` ms into the lesson. `helps` are the times the teacher pressed Help for them;
 * a Help only counts while a slip is open, and fixes it HELP_MS later.
 */
// @spec T-CLASS
export function simAt(p: Profile, ws: SimWorksheet, t: number, helps: readonly number[] = []): StudentView {
  const slips: Slip[] = [];
  const view = (q: number, qSince: number, lines: string[], open: Slip | null, help: Help | null): StudentView => ({
    id: p.id, name: p.name, kind: "sim", q, qSince, lines, open, slips, help, inkSeed: p.inkSeed,
  });
  let cur = p.start;
  let lastHelp: Help | null = null;
  for (let q = 0; q < p.plans.length; q++) {
    const plan = p.plans[q]!;
    const qStart = cur;
    const written = (from: number) => Math.max(0, Math.floor((t - from) / p.pace));
    if (plan.bugLine === null) {
      const end = qStart + (plan.lines.length + 1) * p.pace;
      if (t < end) return view(q, qStart, plan.lines.slice(0, written(qStart)), null, null);
      cur = end;
      lastHelp = null;
      continue;
    }
    const slipAt = qStart + plan.bugLine * p.pace;
    if (t < slipAt) return view(q, qStart, plan.lines.slice(0, written(qStart)), null, null);
    const helped = helps.filter((h) => h >= slipAt).sort((a, b) => a - b)[0];
    const fixAt = Math.min(p.selfFix === null ? Infinity : slipAt + p.selfFix, helped === undefined ? Infinity : helped + HELP_MS);
    const slip: Slip = {
      q,
      line: plan.bugLine,
      prev: plan.bugLine > 1 ? plan.lines[plan.bugLine - 2]! : ws.problems[q]!,
      wrong: plan.lines[plan.bugLine - 1]!,
      label: plan.label,
      source: "injected",
      at: slipAt,
      fixedAt: fixAt <= t ? fixAt : null,
    };
    slips.push(slip);
    const help = helped !== undefined && t >= helped ? helpAt(helped, t) : null;
    if (t < fixAt) return view(q, qStart, plan.lines.slice(0, plan.bugLine), slip, help);
    // Fixed: the right line replaces the wrong one and they carry on with the right working.
    const right = ws.correct[q]!;
    const end = fixAt + (right.length - plan.bugLine + 1) * p.pace;
    if (t < end) return view(q, qStart, right.slice(0, Math.min(right.length, plan.bugLine + written(fixAt))), null, help);
    cur = end;
    lastHelp = help;
  }
  return view(p.plans.length, cur, [], null, lastHelp);
}
