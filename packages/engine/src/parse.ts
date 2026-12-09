import { Q } from "./rational";
import { type Lin, NonLinearError, lin, linAdd, linDiv, linMul, linNeg, linSub } from "./linear";

export class ParseError extends Error {}

export interface Equation {
  readonly lhs: Lin;
  readonly rhs: Lin;
}

type Token = { t: "num"; v: Q } | { t: "x" } | { t: "op"; v: "+" | "-" | "*" | "/" } | { t: "(" } | { t: ")" } | { t: "=" };

function tokenize(src: string): Token[] {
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
    } else if (c === "x" || c === "X") {
      out.push({ t: "x" });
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

class Parser {
  private pos = 0;
  constructor(private readonly toks: Token[]) {}

  parseAll(): Lin {
    if (this.toks.length === 0) throw new ParseError("empty expression");
    const v = this.expr();
    if (this.pos < this.toks.length) throw new ParseError("unexpected trailing input");
    return v;
  }

  private peek(): Token | undefined {
    return this.toks[this.pos];
  }

  /** expr := term (('+'|'-') term)* */
  private expr(): Lin {
    let v = this.term();
    for (;;) {
      const t = this.peek();
      if (t?.t === "op" && (t.v === "+" || t.v === "-")) {
        this.pos++;
        const r = this.term();
        v = t.v === "+" ? linAdd(v, r) : linSub(v, r);
      } else return v;
    }
  }

  /** term := factor (('*' | '/' | implicit) factor)*   (left associative) */
  private term(): Lin {
    let v = this.factor();
    for (;;) {
      const t = this.peek();
      if (t?.t === "op" && t.v === "*") {
        this.pos++;
        v = linMul(v, this.factor());
      } else if (t?.t === "op" && t.v === "/") {
        this.pos++;
        v = linDiv(v, this.factor());
      } else if (t?.t === "x" || t?.t === "(") {
        v = linMul(v, this.factor()); // implicit multiplication: 3x, 2(x+1), (x+1)(2)
      } else return v;
    }
  }

  /** factor := ('-'|'+') factor | number | 'x' | '(' expr ')' */
  private factor(): Lin {
    const t = this.peek();
    if (!t) throw new ParseError("unexpected end of input");
    if (t.t === "op" && (t.v === "-" || t.v === "+")) {
      this.pos++;
      const f = this.factor();
      return t.v === "-" ? linNeg(f) : f;
    }
    if (t.t === "num") {
      this.pos++;
      return lin(0, t.v);
    }
    if (t.t === "x") {
      this.pos++;
      return lin(1, 0);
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
  return new Parser(tokenize(src)).parseAll();
}

/** Parses "lhs = rhs". Throws ParseError / NonLinearError. */
export function parseEquation(src: string): Equation {
  const toks = tokenize(src);
  const eqAt = toks.findIndex((t) => t.t === "=");
  if (eqAt < 0) throw new ParseError("not an equation (no =)");
  if (toks.findIndex((t, i) => i > eqAt && t.t === "=") >= 0) throw new ParseError("more than one =");
  return {
    lhs: new Parser(toks.slice(0, eqAt)).parseAll(),
    rhs: new Parser(toks.slice(eqAt + 1)).parseAll(),
  };
}

export { NonLinearError };
