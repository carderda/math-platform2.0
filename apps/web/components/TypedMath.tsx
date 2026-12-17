"use client";

import { conclusionOf } from "@mf/engine";
import { Fragment } from "react";
import { typedTokens } from "../lib/latex";
import { useLetter } from "./Letter";

/** A typed line (or one side of it) as typed math: STIX, italic letter, true minus. `text` is in x; it shows in the question's letter. */
// @spec S-TYPED
export function TypedMath({ text }: { text: string }) {
  const { letters, swap } = useLetter();
  // Two values on one line: "x = 3, y = 2", "x = 3 and y = 2", "(3, 2)". The words and commas keep their space.
  // A copied equation number, "(2) x + y = 5", keeps its space too, so it doesn't look like 2 times x.
  const bits = letters.length > 1 ? text.split(/\s*(,|;|\band\b)\s*|(?<=^\s*\(\d\))(\s+)(?=[\dxy(])|(\s+)(?=\(\d\)\s*$)/i).filter((b) => b !== undefined) : [text];
  if (bits.length > 1)
    return <span className="typed">{bits.map((b, i) => (i % 2 ? <Fragment key={i}>{/^\s+$/.test(b) ? " " : /^[,;]$/.test(b) ? `${b} ` : ` ${b} `}</Fragment> : b ? <TypedMath key={i} text={b} /> : null))}</span>;
  // G-NONE: the answer in words ("no solution", "all x") is written as words, not as maths symbols.
  if (conclusionOf(text)) return <span className="typed words">{swap(text).trim()}</span>;
  // Words after the maths ("33 true", "9 false, so no solution") stay words with their space (round 3: "33true").
  const tail = /^(.*?[\d)x])\s+([a-wyz][a-z ,']*)\.?$/i.exec(text.trim());
  if (tail && /[a-z]{2}/i.test(tail[2]!))
    return (
      <>
        <TypedMath text={tail[1]!} /> <span className="typed words">{swap(tail[2]!).trim()}</span>
      </>
    );
  return (
    <span className="typed">
      {typedTokens(swap(text), letters).map((k, i, all) => {
        // a sign (e.g. the minus in "-x" or "= -8") hugs what follows; a binary operator is spaced
        const unary = k.t === "op" && (i === 0 || all[i - 1]!.t === "op" || all[i - 1]!.s === "(");
        return (
          <span key={i} className={k.t === "var" ? "tm-var" : k.t === "op" && !unary ? "tm-op" : undefined}>
            {k.s}
          </span>
        );
      })}
    </span>
  );
}
