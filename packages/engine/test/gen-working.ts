/**
 * Generated student working for property tests: many valid ways to solve a linear equation, and wrong moves that
 * still land on the right x. Each case says what the grader must do with it, so the grader is checked against the
 * maths, not against the handful of examples a reviewer happened to type.
 */
import { makeRng, type Rng } from "../src/rng";

export interface Case {
  /** What the case is, for the failure message. */
  name: string;
  problem: string;
  lines: string[];
}

/** a·x + b written the way a student would: "3x - 5", "-x", "7", "x". */
export function side(a: number, b: number): string {
  const x = a === 0 ? "" : a === 1 ? "x" : a === -1 ? "-x" : `${a}x`;
  if (!x) return `${b}`;
  if (b === 0) return x;
  return `${x} ${b < 0 ? "-" : "+"} ${Math.abs(b)}`;
}
const eq = (a1: number, b1: number, a2: number, b2: number): string => `${side(a1, b1)} = ${side(a2, b2)}`;
/** A both-sides row: the same part on each side. */
const row = (part: string): string => `${part} ${part}`;
/** "+3", "-3", "-2x", "+x" as one part of a row. */
const addPart = (a: number, b: number): string => {
  const s = side(a, b).replace(/\s+/g, "");
  return s.startsWith("-") ? s : `+${s}`;
};

/** A problem a1·x + b1 = a2·x + b2 with a whole-number answer, x on both sides. */
export interface Lin2 {
  a1: number;
  b1: number;
  a2: number;
  b2: number;
  x: number;
}
export function randomProblem(rng: Rng): Lin2 {
  for (;;) {
    const x = rng.nz(-9, 9);
    const a1 = rng.nz(-9, 9);
    const a2 = rng.nz(-9, 9);
    if (a1 === a2) continue;
    const b1 = rng.int(-12, 12);
    const b2 = (a1 - a2) * x + b1;
    if (Math.abs(b2) > 60) continue;
    return { a1, b1, a2, b2, x };
  }
}

/**
 * Valid working, every move shown. Variants: x terms first or numbers first, both moves in one row, two rows before
 * the line, dividing by a negative or by its size then flipping the sign, the answer written x = n or n = x.
 */
export function validCases(seed: number, count: number): Case[] {
  const rng = makeRng(seed);
  const out: Case[] = [];
  for (let i = 0; i < count; i++) {
    const p = randomProblem(rng);
    const { a1, b1, a2, b2, x } = p;
    const k = a1 - a2;
    const problem = eq(a1, b1, a2, b2);
    const lines: string[] = [];
    const style = rng.int(0, 3);
    if (style === 0) {
      // x first, then numbers.
      lines.push(row(addPart(-a2, 0)), eq(k, b1, 0, b2), row(addPart(0, -b1)));
      if (b1 === 0) lines.splice(2, 1);
      lines.push(eq(k, 0, 0, b2 - b1));
    } else if (style === 1) {
      // numbers first, then x.
      if (b1 !== 0) lines.push(row(addPart(0, -b1)), eq(a1, 0, a2, b2 - b1));
      lines.push(row(addPart(-a2, 0)), eq(k, 0, 0, b2 - b1));
    } else if (style === 2) {
      // both moves in one row.
      lines.push(row(addPart(-a2, -b1)), eq(k, 0, 0, b2 - b1));
    } else {
      // two rows, then the line both give.
      lines.push(row(addPart(-a2, 0)));
      if (b1 !== 0) lines.push(row(addPart(0, -b1)));
      lines.push(eq(k, 0, 0, b2 - b1));
    }
    if (k !== 1) {
      const finish = rng.int(0, 2);
      if (finish === 0 || k > 0) lines.push(row(`/${k < 0 ? `(${k})` : k}`), `x = ${x}`);
      else if (finish === 1) lines.push(row(`/${-k}`), `-x = ${-x}`, `x = ${x}`);
      // −x = n to x = −n needs no row; nor does dividing by the size and writing the flipped sign straight away.
      else if (k === -1) lines.push(`x = ${x}`);
      else lines.push(row(`/${-k}`), `x = ${x}`);
    }
    if (rng.chance(0.25)) lines[lines.length - 1] = `${x} = x`;
    out.push({ name: `valid style ${style}`, problem, lines });
  }
  return out;
}

/**
 * Wrong rows whose next line is what the RIGHT move gives, so the final x is right but a move is wrong. The grader
 * must cross the row: same sign instead of the opposite, the wrong number, ÷ where − was needed, a wrong row next to
 * a right one.
 */
export function wrongRowCases(seed: number, count: number): Case[] {
  const rng = makeRng(seed);
  const out: Case[] = [];
  while (out.length < count) {
    const { a1, b1, a2, b2, x } = randomProblem(rng);
    const k = a1 - a2;
    if (b1 === 0 || Math.abs(b1) === 1 || k === 1 || k === -1) continue;
    const problem = eq(a1, b1, a2, b2);
    const kind = rng.int(0, 3);
    const wrong =
      kind === 0
        ? row(addPart(0, b1)) // same sign: +3 to cancel +3
        : kind === 1
          ? row(addPart(0, -b1 - (b1 > 0 ? 1 : -1))) // the wrong number
          : kind === 2
            ? row(`/${b1 < 0 ? `(${b1})` : b1}`) // divide to cancel a number that was added
            : row(addPart(0, b1)); // placed with a right row before it (below)
    const lines =
      kind === 3
        ? [row(addPart(-a2, 0)), wrong, eq(k, 0, 0, b2 - b1), row(`/${k < 0 ? `(${k})` : k}`), `x = ${x}`]
        : [row(addPart(-a2, 0)), eq(k, b1, 0, b2), wrong, eq(k, 0, 0, b2 - b1), row(`/${k < 0 ? `(${k})` : k}`), `x = ${x}`];
    out.push({ name: `wrong row kind ${kind}: ${wrong}`, problem, lines });
  }
  return out;
}

/** Valid working with a pointless detour (×m then ÷m) put in: right, but the detour is an extra move (G-EXTRA). */
export function detourCases(seed: number, count: number): Case[] {
  return validCases(seed, count).map((c, i) => {
    const i0 = c.lines.findIndex((l) => l.includes("="));
    // Not the x coefficient: ×4 on 4x = 20 is the wrong-inverse mistake (G-ROW), not a harmless detour.
    const coefs = [...c.lines[i0]!.matchAll(/(\d*)x/g)].map((g) => Number(g[1] || 1));
    const m = [2, 3, 5, 7, 11].filter((k) => !coefs.includes(k))[i % 2]!;
    const line = c.lines[i0]!;
    const [l, r] = line.split("=").map((s) => s.trim());
    const doubled = `${m}(${l}) = ${m}(${r})`;
    return { name: `detour ×${m}`, problem: c.problem, lines: [...c.lines.slice(0, i0 + 1), row(`*${m}`), doubled, row(`/${m}`), line, ...c.lines.slice(i0 + 1)] };
  });
}

export { makeRng };

/**
 * A right row, then a line that does that move AND the next one in your head (−3x, then 4x = 12 straight from
 * 7x + 5 = 3x + 17). The row is right; the line only skips a move, so it gets the dashed gap, never a cross.
 */
export function rowThenSkipCases(seed: number, count: number): Case[] {
  const rng = makeRng(seed);
  const out: Case[] = [];
  while (out.length < count) {
    const { a1, b1, a2, b2, x } = randomProblem(rng);
    const k = a1 - a2;
    if (b1 === 0) continue;
    const problem = eq(a1, b1, a2, b2);
    const first = rng.chance(0.5) ? row(addPart(-a2, 0)) : row(addPart(0, -b1));
    const lines = [first, eq(k, 0, 0, b2 - b1)];
    if (k !== 1) lines.push(row(`/${k < 0 ? `(${k})` : k}`), `x = ${x}`);
    out.push({ name: `row then skip: ${first}`, problem, lines });
  }
  return out;
}

/**
 * A row that is a right move, then a line that did a DIFFERENT right move (the row says −3, the line moved the x
 * term instead). The row isn't wrong, it just isn't what the line did: never "wrong opposite" (round 3, seed 30).
 */
export function rowMismatchCases(seed: number, count: number): Case[] {
  const rng = makeRng(seed);
  const out: Case[] = [];
  while (out.length < count) {
    const { a1, b1, a2, b2 } = randomProblem(rng);
    if (b1 === 0) continue;
    const problem = eq(a1, b1, a2, b2);
    out.push({ name: "row says one move, line did another", problem, lines: [row(addPart(0, -b1)), eq(a1 - a2, b1, 0, b2)] });
  }
  return out;
}
