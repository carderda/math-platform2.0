import { typedTokens } from "../lib/latex";

/** A typed line (or one side of it) as typed math: STIX, italic x, true minus. */
// @spec S-TYPED
export function TypedMath({ text }: { text: string }) {
  return (
    <span className="typed">
      {typedTokens(text).map((k, i, all) => {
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
