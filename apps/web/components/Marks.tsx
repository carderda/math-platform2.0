import type { LineMark } from "../lib/marks";

const TICK = "M6 11.5 L9.5 15 L16 7.5";
const CROSS = "M7 7 L15 15 M15 7 L7 15";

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
  // G-ONESIDE, G-EXTRA: a wrong or extra both-sides row gets a small mark of its own.
  // A right row gets no mark at all (Carson, 11 Dec 2026): only problems are flagged.
  if (mark === "op-ok") return null;
  if (mark === "op-extra") return <span>EXTRA MOVE</span>;
  if (mark === "op-wrong-op")
    return (
      <>
        <Square fill="var(--bad)" path={CROSS} stroke="#fff" size={16} label="both-sides step undoes the wrong way" />
        <span>WRONG OPPOSITE</span>
      </>
    );
  if (mark === "op-one-side" || mark === "op-mismatch" || mark === "op-invalid")
    return (
      <>
        <Square fill="var(--bad)" path={CROSS} stroke="#fff" size={16} label="both-sides step wrong" />
        <span>{mark === "op-one-side" ? "ONE SIDE ONLY" : mark === "op-mismatch" ? "NOT THE SAME" : "CAN\u2019T × OR ÷ BY 0"}</span>
      </>
    );
  if (mark === "mistake") return <Square fill="var(--bad)" path={CROSS} stroke="#fff" label="mistake" />;
  if (mark === "follow")
    return (
      <>
        <span className="chip">
          <Square fill="var(--follow)" path={TICK} stroke="var(--ok)" size={18} label="step done right" />
          STEP
        </span>
        <span className="chip">
          <Square fill="var(--follow)" path={CROSS} stroke="var(--bad)" size={18} label="result is wrong because of the mistake above" />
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
