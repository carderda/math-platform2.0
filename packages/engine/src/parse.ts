import { Q } from "./rational";
import { type Lin, NonLinearError, lin, linAdd, linDiv, linMul, linNeg, linSub } from "./linear";

export class ParseError extends Error {}

export interface Equation {
  readonly lhs: Lin;
  readonly rhs: Lin;
}

type Token = { t: "num"; v: Q } | { t: "var"; v: string } | { t: "op"; v: "+" | "-" | "*" | "/" } | { t: "(" } | { t: ")" } | { t: "=" };

/** What the parser builds: expressions in x (Lin) or in x and y (Lin2). Same grammar for both. */
export interface Algebra<T> {
  /** The letters it accepts, lower case. */
  readonly letters: string;
  num(v: Q): T;
  letter(c: string): T;
  add(p: T, q: T): T;
  sub(p: T, q: T): T;
  neg(p: T): T;
  mul(p: T, q: T): T;
  div(p: T, q: T): T;
}

const ONE_LETTER: Algebra<Lin> = { letters: "x", num: (v) => lin(0, v), letter: () => lin(1, 0), add: linAdd, sub: linSub, neg: linNeg, mul: linMul, div: linDiv };

function tokenize(src: string, letters: string): Token[] {
  const s = src
    .replace(/[−–—]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/");
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i] as string;
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j] as string)) j++;
      const lit = s.slice(i, j);
      if (!/^(\d+\.?\d*|\.\d+)$/.test(lit)) throw new ParseError(`bad number "${lit}"`);
      const [whole = "", frac = ""] = lit.split(".");
      out.push({ t: "num", v: Q.of(BigInt((whole || "0") + frac), 10n ** BigInt(frac.length)) });
      i = j;
    } else if (letters.includes(c.toLowerCase())) {
      out.push({ t: "var", v: c.toLowerCase() });
      i++;
    } else if (c === "+" || c === "-" || c === "*" || c === "/") {
      out.push({ t: "op", v: c });
      i++;
    } else if (c === "(" || c === ")" || c === "=") {
      out.push({ t: c });
      i++;
    } else {
      throw new ParseError(`unexpected character "${c}"`);
    }
  }
  return out;
}

class Parser<T> {
  private pos = 0;
  constructor(private readonly toks: Token[], private readonly alg: Algebra<T>) {}

  parseAll(): T {
    if (this.toks.length === 0) throw new ParseError("empty expression");
    const v = this.expr();
    if (this.pos < this.toks.length) throw new ParseError("unexpected trailing input");
    return v;
  }

  private peek(): Token | undefined {
    return this.toks[this.pos];
  }

  /** expr := term (('+'|'-') term)* */
  private expr(): T {
    let v = this.term();
    for (;;) {
      const t = this.peek();
      if (t?.t === "op" && (t.v === "+" || t.v === "-")) {
        this.pos++;
        const r = this.term();
        v = t.v === "+" ? this.alg.add(v, r) : this.alg.sub(v, r);
      } else return v;
    }
  }

  /** term := factor (('*' | '/' | implicit) factor)*   (left associative) */
  private term(): T {
    let v = this.factor();
    for (;;) {
      const t = this.peek();
      if (t?.t === "op" && t.v === "*") {
        this.pos++;
        v = this.alg.mul(v, this.factor());
      } else if (t?.t === "op" && t.v === "/") {
        this.pos++;
        v = this.alg.div(v, this.factor());
      } else if (t?.t === "var" || t?.t === "(") {
        v = this.alg.mul(v, this.factor()); // implicit multiplication: 3x, 2(x+1), (x+1)(2)
      } else return v;
    }
  }

  /** factor := ('-'|'+') factor | number | 'x' | '(' expr ')' */
  private factor(): T {
    const t = this.peek();
    if (!t) throw new ParseError("unexpected end of input");
    if (t.t === "op" && (t.v === "-" || t.v === "+")) {
      this.pos++;
      const f = this.factor();
      return t.v === "-" ? this.alg.neg(f) : f;
    }
    if (t.t === "num") {
      this.pos++;
      return this.alg.num(t.v);
    }
    if (t.t === "var") {
      this.pos++;
      return this.alg.letter(t.v);
    }
    if (t.t === "(") {
      this.pos++;
      const v = this.expr();
      if (this.peek()?.t !== ")") throw new ParseError("missing )");
      this.pos++;
      return v;
    }
    throw new ParseError("unexpected token");
  }
}

/** Parses an expression in x. Throws ParseError (syntax) or NonLinearError (not linear). */
export function parseExpr(src: string): Lin {
  return new Parser(tokenize(src, "x"), ONE_LETTER).parseAll();
}

/** Parses "lhs = rhs". Throws ParseError / NonLinearError. */
export const parseEquation = (src: string): Equation => parseSides(src, ONE_LETTER);

/** Both sides of "lhs = rhs", in whatever letters `alg` accepts. */
export function parseSides<T>(src: string, alg: Algebra<T>): { lhs: T; rhs: T } {
  const toks = tokenize(src, alg.letters);
  const eqAt = toks.findIndex((t) => t.t === "=");
  if (eqAt < 0) throw new ParseError("not an equation (no =)");
  if (toks.findIndex((t, i) => i > eqAt && t.t === "=") >= 0) throw new ParseError("more than one =");
  return {
    lhs: new Parser(toks.slice(0, eqAt), alg).parseAll(),
    rhs: new Parser(toks.slice(eqAt + 1), alg).parseAll(),
  };
}

export { NonLinearError };
