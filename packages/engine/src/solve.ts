import { Q } from "./rational";
import { letterOf, swapLetter } from "./letter";
import { type Equation, parseEquation } from "./parse";

export type Solution = { kind: "unique"; x: Q } | { kind: "all" } | { kind: "none" };

/** Solution set of lhs = rhs, exactly. */
export function solveEquation(eq: Equation): Solution {
  const a = eq.lhs.a.sub(eq.rhs.a); // (a)x + (b) = 0
  const b = eq.lhs.b.sub(eq.rhs.b);
  if (a.isZero()) return b.isZero() ? { kind: "all" } : { kind: "none" };
  return { kind: "unique", x: b.neg().div(a) };
}

/** Solves a question written in any one letter. */
export const solveText = (src: string): Solution => solveEquation(parseEquation(swapLetter(src, letterOf(src))));

export function sameSolution(p: Solution, q: Solution): boolean {
  if (p.kind !== q.kind) return false;
  return p.kind === "unique" && q.kind === "unique" ? p.x.eq(q.x) : true;
}

/** "5", "-3/4", "no solution", "all x" (or the question's own letter). */
export function showSolution(s: Solution, letter = "x"): string {
  return s.kind === "unique" ? s.x.toString() : s.kind === "all" ? `all ${letter}` : "no solution";
}

/** True for exactly the shape "x = c" (a solved line). */
export function isSolvedForm(eq: Equation): boolean {
  return eq.lhs.a.eq(Q.ONE) && eq.lhs.b.isZero() && eq.rhs.a.isZero();
}
