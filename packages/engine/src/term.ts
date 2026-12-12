// @spec E-TERM
import { type Lin, lin, linSub } from "./linear";
import { parseEquation, parseExpr } from "./parse";
import { Q } from "./rational";
import { solveEquation } from "./solve";

/** One top-level additive term of a line, with its place in the line's text (sign included). */
export interface TermSpan {
  side: "lhs" | "rhs";
  /** Character range in the line text, end exclusive. Covers the term's own sign, e.g. "+ 7" or "-3x". */
  start: number;
  end: number;
  text: string;
  value: Lin;
}

export interface WrongTerm {
  /** The single term of the wrong line that differs. */
  term: TermSpan;
  /** What that term should have been for the line to follow from the previous one. */
  expected: Lin;
  /** The wrong line with only that term replaced; it has the same solution set as the previous line. */
  corrected: string;
}

const MINUS = /[−–—-]/;

/** Splits "lhs = rhs" into its top-level terms. Null if the line has no single "=". */
export function splitTerms(line: string): TermSpan[] | null {
  const eqAt = line.indexOf("=");
  if (eqAt < 0 || line.indexOf("=", eqAt + 1) >= 0) return null;
  const out: TermSpan[] = [];
  const side = (from: number, to: number, which: "lhs" | "rhs") => {
    let depth = 0;
    let start = -1;
    let prev = ""; // previous non-space character
    const push = (end: number) => {
      if (start < 0) return;
      let e = end;
      while (e > start && /\s/.test(line[e - 1] as string)) e--;
      const text = line.slice(start, e);
      out.push({ side: which, start, end: e, text, value: parseExpr(text) });
    };
    for (let i = from; i < to; i++) {
      const c = line[i] as string;
      if (/\s/.test(c)) continue;
      const binarySign = depth === 0 && (c === "+" || MINUS.test(c)) && /[0-9.xX)]/.test(prev);
      if (binarySign) {
        push(i);
        start = i;
      } else if (start < 0) start = i;
      if (c === "(") depth++;
      if (c === ")") depth--;
      prev = c;
    }
    push(to);
  };
  side(0, eqAt, "lhs");
  side(eqAt + 1, line.length, "rhs");
  return out;
}

type Kind = "x" | "n" | "mixed" | "zero";
const kindOf = (v: Lin): Kind => (v.a.isZero() ? (v.b.isZero() ? "zero" : "n") : v.b.isZero() ? "x" : "mixed");
const linEq = (p: Lin, q: Lin): boolean => p.a.eq(q.a) && p.b.eq(q.b);
const scale = (p: Lin, f: Q): Lin => lin(p.a.mul(f), p.b.mul(f));

function renderTerm(v: Lin, first: boolean): string {
  const c = v.a.isZero() ? v.b : v.a;
  const mag = c.sign() < 0 ? c.neg() : c;
  const body = v.a.isZero() ? mag.toString() : mag.eq(Q.ONE) ? "x" : `${mag}x`;
  if (first) return c.sign() < 0 ? `-${body}` : body;
  return c.sign() < 0 ? `- ${body}` : `+ ${body}`;
}

/**
 * Which single term of a wrong line differs, judged against the line before it (the problem for line 1).
 *
 * Every term of the wrong line is first "explained" if it is carried over from the previous line:
 * the same term on the same side, or the term moved across "=" with its sign flipped, all optionally
 * scaled by one common factor (dividing out, clearing fractions) and with brackets read as their
 * expanded parts. The wrong term is an unexplained term that, replaced by a term of the same kind,
 * makes the line follow. Ties prefer a sign flip, then an integer fix, then reading order. On a solved
 * line "x = c" it is always c. Returns null when no single term can be blamed (for example a term was
 * dropped); the UI then marks the whole line. When the previous line has no solution or every x (G-NONE), the
 * line follows when it keeps that: the same mismatch of numbers once the x terms match, or both sides equal.
 */
export function wrongTerm(prevLine: string, line: string): WrongTerm | null {
  let prevTerms: TermSpan[] | null;
  let terms: TermSpan[] | null;
  let s: Q | null;
  /** G-NONE: how (lhs − rhs) must change for the line to follow, when the previous line has no unique answer. */
  let need: Lin | null = null;
  try {
    const prevEq = parseEquation(prevLine);
    const prevSol = solveEquation(prevEq);
    s = prevSol.kind === "unique" ? prevSol.x : null;
    if (s === null) {
      const here = parseEquation(line);
      const d = linSub(here.lhs, here.rhs), pd = linSub(prevEq.lhs, prevEq.rhs);
      need = lin(d.a.neg(), pd.b.sub(d.b)); // to (0, the previous mismatch); every x: the mismatch is 0
      if (need.a.isZero() && need.b.isZero()) return null;
    }
    prevTerms = splitTerms(prevLine);
    terms = splitTerms(line);
  } catch {
    return null;
  }
  if (!prevTerms || !terms) return null;

  // Residual of (lhs - rhs) at the previous line's solution; zero means the line already follows.
  const eq = parseEquation(line);
  const diff = linSub(eq.lhs, eq.rhs);
  const r = s !== null ? diff.a.mul(s).add(diff.b) : Q.ONE; // non-zero placeholder when `need` decides
  if (r.isZero()) return null;

  // Every term carried over unchanged (same side, same value): a term was dropped, nothing to point at.
  const carried = (t: TermSpan): boolean => prevTerms.some((p) => p.side === t.side && linEq(p.value, t.value));
  if (terms.every(carried)) return null;

  // The term values, with sign normalised to "as seen from the left side".
  const sided = (t: TermSpan): Lin => (t.side === "lhs" ? t.value : scale(t.value, Q.of(-1)));
  const prevParts: Lin[] = prevTerms.flatMap((t) => {
    const v = sided(t);
    const parts = [v];
    if (kindOf(v) === "mixed") parts.push(lin(v.a, 0), lin(0, v.b));
    return parts;
  });

  // Candidate scale factors: 1 plus every ratio between a term here and a same-kind part before.
  const factors: Q[] = [Q.ONE];
  for (const t of terms) {
    const w = sided(t);
    for (const p of prevParts) {
      const k = kindOf(w);
      if (k === "x" && kindOf(p) === "x") factors.push(w.a.div(p.a));
      if (k === "n" && kindOf(p) === "n") factors.push(w.b.div(p.b));
    }
  }
  const explainedBy = (f: Q) => terms.map((t) => prevParts.some((p) => linEq(sided(t), scale(p, f))));
  // Factors that explain more terms first; f = 1 wins ties. A factor that explains every term is a
  // coincidence (the line is wrong, so something is unexplained), so we move on to the next one.
  const ranked = factors
    .map((f, i) => ({ e: explainedBy(f), i }))
    .map((x) => ({ ...x, n: x.e.filter(Boolean).length }))
    .sort((p, q) => q.n - p.n || p.i - q.i);

  // The same-kind replacement for a term that makes the line follow, or null.
  const fixFor = (t: TermSpan): Lin | null => {
    const k = kindOf(t.value);
    if (need) {
      // Only one kind of term can change: the other part of the change must already be zero.
      const by = (q: Q): Q => (t.side === "lhs" ? q : q.neg());
      if ((k === "n" || k === "zero") && need.a.isZero()) return lin(0, t.value.b.add(by(need.b)));
      if (k === "x" && need.b.isZero()) return lin(t.value.a.add(by(need.a)), 0);
      return null;
    }
    const sign = t.side === "lhs" ? Q.of(-1) : Q.ONE;
    if (k === "n" || k === "zero") return lin(0, t.value.b.add(sign.mul(r)));
    if (k === "x" && s !== null && !s.isZero()) return lin(t.value.a.add(sign.mul(r).div(s)), 0);
    return null;
  };
  type Cand = { t: TermSpan; v: Lin };
  const rank = (c: Cand): number => {
    if (linEq(c.v, scale(c.t.value, Q.of(-1)))) return 0;
    return (c.v.a.isZero() ? c.v.b : c.v.a).isInt() ? 1 : 2;
  };
  const choose = (ts: TermSpan[]): Cand | null =>
    ts
      .map((t) => ({ t, v: fixFor(t) }))
      .filter((c): c is Cand => c.v !== null)
      .sort((p, q) => rank(p) - rank(q))[0] ?? null;

  let pick: Cand | null = null;
  const constOfSolved =
    terms.length === 2 && terms.some((u) => linEq(u.value, lin(1, 0))) ? terms.find((t) => kindOf(t.value) === "n") : undefined;
  if (constOfSolved) pick = choose([constOfSolved]);
  for (const { e } of ranked) {
    if (pick) break;
    pick = choose(terms.filter((_, i) => !e[i]));
  }
  // Last resort: any term that is not carried over unchanged (same side, same value).
  if (!pick) pick = choose(terms.filter((t) => !carried(t)));
  if (!pick) return null;

  const { t, v } = pick;
  const first = !terms.some((u) => u.side === t.side && u.start < t.start);
  let replacement = kindOf(v) === "zero" ? "" : renderTerm(v, first);
  if (replacement === "" && !terms.some((u) => u.side === t.side && u !== t)) replacement = "0";
  const corrected = (line.slice(0, t.start) + replacement + line.slice(t.end)).replace(/\s+/g, " ").trim();
  return { term: t, expected: v, corrected };
}
