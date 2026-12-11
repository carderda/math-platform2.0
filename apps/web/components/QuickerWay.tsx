import type { StepTip } from "@mf/engine";
import { tipParts } from "../lib/step-wording";
import { MathLine } from "./MathPiece";
import { TypedMath } from "./TypedMath";

/** G-TIP: after SOLVED, one note on a quicker way. Shown only when the working took more than it needed. */
// @spec G-TIP
export function QuickerWay({ tip }: { tip: StepTip }) {
  return (
    <div className="quicker" data-tip={tip.kind}>
      <b>[ QUICKER WAY ]</b>
      <p>
        {tipParts(tip).map((p, i) =>
          p.math ? (p.text.includes("=") ? <MathLine key={i} text={p.text} /> : <span key={i} className="mline"><TypedMath text={p.text} /></span>) : <span key={i}>{p.text}</span>,
        )}
      </p>
    </div>
  );
}
