import { composeInk, strokePath } from "@mf/ink";

/** Handwriting for a piece of a line, replayed from Carson's glyph library (deterministic per seed). */
// @spec S-INK
export function InkMath({ text, seed, size = 24 }: { text: string; seed: number; size?: number }) {
  const ink = composeInk(text, { size, seed, messiness: 0.55 });
  const w = Math.max(1, Math.ceil(ink.width));
  const h = Math.max(1, Math.ceil(ink.height));
  return (
    <svg className="ink" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={text}>
      <g fill="none" stroke="#14161a" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        {ink.strokes.map((s, i) => (
          <path key={i} d={strokePath(s)} />
        ))}
      </g>
    </svg>
  );
}
