import type { LineMark } from "../lib/marks";

const TICK = "M6 11.5 L9.5 15 L16 7.5";
const CROSS = "M7 7 L15 15 M15 7 L7 15";
const UP = "M11 16.5 V6 M6.5 10.5 L11 6 L15.5 10.5";

function Square({ fill, path, stroke, size = 22, label }: { fill: string; path: string; stroke: string; size?: number; label: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" role="img" aria-label={label}>
      <rect x="0" y="0" width="22" height="22" fill={fill} />
      <path d={path} fill="none" stroke={stroke} strokeWidth={2.6} strokeLinecap="square" />
    </svg>
  );
}

/** The margin mark for one working line (SPEC section 2): icon only, except follow-through and SOLVED. */
// @spec S-COLOURS
export function Mark({ mark, solved }: { mark: LineMark; solved?: boolean }) {
  if (mark === "mistake") return <Square fill="var(--bad)" path={CROSS} stroke="#fff" label="mistake" />;
  if (mark === "follow")
    return (
      <>
        <span className="chip">
          <Square fill="var(--follow)" path={TICK} stroke="var(--ok)" size={18} label="step done right" />
          STEP
        </span>
        <span className="chip">
          <Square fill="var(--follow)" path={UP} stroke="var(--bad)" size={18} label="result comes from the mistake above" />
          RESULT
        </span>
      </>
    );
  return (
    <>
      <Square fill="var(--ok)" path={TICK} stroke="#fff" label="correct" />
      {solved ? <span className="solved">SOLVED</span> : null}
    </>
  );
}
