/** Transcription helpers: the checker's plain-text line, as LaTeX and as typed-math tokens. */

type Tok = { t: "num" | "var" | "op" | "lp" | "rp" | "other"; s: string };

function lex(text: string, letter = "x"): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < text.length; ) {
    const c = text[i]!;
    if (c === " ") { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < text.length && /[0-9.]/.test(text[j]!)) j++;
      out.push({ t: "num", s: text.slice(i, j) });
      i = j;
      continue;
    }
    if (letter.includes(c.toLowerCase())) out.push({ t: "var", s: c.toLowerCase() });
    else if (c === "(" || c === "[") out.push({ t: "lp", s: "(" });
    else if (c === ")" || c === "]") out.push({ t: "rp", s: ")" });
    else if ("+-−*×·:÷/=".includes(c)) out.push({ t: "op", s: ({ "−": "-", "×": "*", "·": "*", "÷": ":" } as Record<string, string>)[c] ?? c });
    // anything else is kept exactly as typed, never dropped (e.g. "y", "^", letters in a garbled line)
    else out.push({ t: "other", s: c });
    i++;
  }
  return out;
}

type Item = { k: "tok"; tok: Tok } | { k: "grp"; inner: Item[]; open?: boolean } | { k: "frac"; num: Item[]; den: Item[] };

function group(toks: Tok[]): Item[] {
  const stack: Item[][] = [[]];
  for (const tok of toks) {
    if (tok.t === "lp") stack.push([]);
    else if (tok.t === "rp" && stack.length > 1) {
      const inner = stack.pop()!;
      stack[stack.length - 1]!.push({ k: "grp", inner });
    } else stack[stack.length - 1]!.push({ k: "tok", tok });
  }
  // an unclosed "(" stays unclosed in the transcription
  while (stack.length > 1) { const inner = stack.pop()!; stack[stack.length - 1]!.push({ k: "grp", inner, open: true }); }
  return fold(stack[0]!);
}

const isOp = (it: Item | undefined): boolean => it?.k === "tok" && it.tok.t === "op";

/** a / b binds the product run on its left (e.g. 2x, (x + 1)) to the single item on its right. */
function fold(items: Item[]): Item[] {
  const xs = items.map((it): Item => (it.k === "grp" ? { ...it, inner: fold(it.inner) } : it));
  const out: Item[] = [];
  for (let i = 0; i < xs.length; i++) {
    const it = xs[i]!;
    if (it.k === "tok" && it.tok.s === "/" && out.length && xs[i + 1] && !isOp(xs[i + 1])) {
      let start = out.length;
      while (start > 0 && !isOp(out[start - 1])) start--;
      const num = out.splice(start);
      out.push({ k: "frac", num, den: [xs[++i]!] });
    } else out.push(it);
  }
  return out;
}

const OPS: Record<string, string> = { "*": "\\times", ":": "\\div" };
const unwrap = (xs: Item[]): Item[] => (xs.length === 1 && xs[0]!.k === "grp" ? xs[0]!.inner : xs);

function render(items: Item[]): string {
  let s = "";
  items.forEach((it, i) => {
    if (it.k === "tok" && it.tok.t === "op") {
      const op = OPS[it.tok.s] ?? it.tok.s;
      const unary = i === 0 || isOp(items[i - 1]);
      s += unary ? op : ` ${op} `;
    } else if (it.k === "tok" && it.tok.t === "other") s += /[\\{}#$%&_~]/.test(it.tok.s) ? `\\${it.tok.s}` : it.tok.s;
    else if (it.k === "tok") s += it.tok.s;
    else if (it.k === "grp") s += it.open ? `(${render(it.inner)}` : `(${render(it.inner)})`;
    else s += `\\frac{${render(unwrap(it.num))}}{${render(unwrap(it.den))}}`;
  });
  return s;
}

/** LaTeX for a transcribed line, e.g. "(x + 1)/2 = 5" -> "\frac{x + 1}{2} = 5". */
// @spec S-INK
export const toLatex = (text: string): string => render(group(lex(text)));

export type TypedTok = { t: "num" | "var" | "op" | "paren" | "other"; s: string };
const SHOW: Record<string, string> = { "-": "−", "*": "×", ":": "÷" };

/** Tokens for typed-math display (STIX): the question's letter (or letters, "xy") in italic, true minus sign, × and ÷. */
// @spec S-TYPED
export const typedTokens = (text: string, letter = "x"): TypedTok[] =>
  lex(text, letter).map((k) => (k.t === "lp" || k.t === "rp" ? { t: "paren", s: k.s } : k.t === "op" ? { t: "op", s: SHOW[k.s] ?? k.s } : { t: k.t, s: k.s }));
