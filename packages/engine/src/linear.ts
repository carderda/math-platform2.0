import { Q } from "./rational";

/** A linear expression a·x + b with exact coefficients. */
export interface Lin {
  readonly a: Q;
  readonly b: Q;
}

export class NonLinearError extends Error {}

export const lin = (a: Q | number, b: Q | number): Lin => ({
  a: typeof a === "number" ? Q.of(a) : a,
  b: typeof b === "number" ? Q.of(b) : b,
});

export const linAdd = (p: Lin, q: Lin): Lin => lin(p.a.add(q.a), p.b.add(q.b));
export const linSub = (p: Lin, q: Lin): Lin => lin(p.a.sub(q.a), p.b.sub(q.b));
export const linNeg = (p: Lin): Lin => lin(p.a.neg(), p.b.neg());
export const linScale = (p: Lin, k: Q): Lin => lin(p.a.mul(k), p.b.mul(k));
export const isConst = (p: Lin): boolean => p.a.isZero();

/** Product; only defined when at least one factor is constant (otherwise the result would be quadratic). */
export function linMul(p: Lin, q: Lin): Lin {
  if (isConst(p)) return linScale(q, p.b);
  if (isConst(q)) return linScale(p, q.b);
  throw new NonLinearError("product of two expressions containing x");
}

/** Quotient; only defined for a non-zero constant divisor. */
export function linDiv(p: Lin, q: Lin): Lin {
  if (!isConst(q)) throw new NonLinearError("division by an expression containing x");
  if (q.b.isZero()) throw new RangeError("division by zero");
  return linScale(p, Q.ONE.div(q.b));
}
