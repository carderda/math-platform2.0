import { composeInk, strokePath } from "@mf/ink";

/** Handwriting for a piece of a line, replayed from Carson's glyph library (deterministic per seed). */
// @spec S-INK
export function InkMath({ text, seed, size = 24 }: { text: string; seed: number; size?: number }) {
  const ink = composeInk(text, { size, seed, messiness: 0.55 });
  const w = Math.max(1, Math.ceil(ink.width));
  const h = Math.max(1, Math.ceil(ink.height));
  return (
    // Sized in em, so the working's fit-to-page step (--eq-size) shrinks handwriting with typed maths.
    <svg className="ink" viewBox={`0 0 ${w} ${h}`} style={{ width: `${(w / size) * (24 / 26)}em`, height: `${(h / size) * (24 / 26)}em` }} role="img" aria-label={text}>
      <g fill="none" stroke="#14161a" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        {ink.strokes.map((s, i) => (
          <path key={i} d={strokePath(s)} />
        ))}
      </g>
    </svg>
  );
}
