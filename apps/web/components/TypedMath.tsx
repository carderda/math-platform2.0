"use client";

import { conclusionOf } from "@mf/engine";
import { typedTokens } from "../lib/latex";
import { useLetter } from "./Letter";

/** A typed line (or one side of it) as typed math: STIX, italic letter, true minus. `text` is in x; it shows in the question's letter. */
// @spec S-TYPED
export function TypedMath({ text }: { text: string }) {
  const { letters, swap } = useLetter();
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
