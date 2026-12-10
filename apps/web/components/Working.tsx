import type { ReactNode } from "react";
import type { Marking } from "../lib/marks";
import { Mark } from "./Marks";

export interface WorkRow {
  key: string;
  /** Left side, "=", right side: three cells so every "=" shares one column. */
  lhs: ReactNode;
  eq: ReactNode;
  rhs: ReactNode;
  /** Typing in place: the row is a text field on the writing line instead of the three cells. */
  input?: ReactNode;
  onClick?: () => void;
}

/**
 * The left page: the problem (plain, unboxed) and the working lines. Before Submit nothing is marked;
 * after Submit each line is boxed with its verdict shadow and margin mark (SPEC section 2).
 */
// @spec S-SUBMIT
export function Working({ problem, rows, marking, extra }: { problem: WorkRow; rows: WorkRow[]; marking: Marking | null; extra?: ReactNode }) {
  const unreadable = new Set(marking?.kind === "unreadable" ? marking.lines : []);
  return (
    <div className="work" data-testid="working">
      <div className="row">
        <div className="eqn given" data-line="0">
          <span className="l">{problem.lhs}</span>
          <span>{problem.eq}</span>
          <span className="r">{problem.rhs}</span>
        </div>
      </div>
      {rows.map((r, i) => {
        const n = i + 1;
        if (r.input)
          return (
            <div className="row" key={r.key}>
              <div className="eqn writing typing" data-line={n} data-mark="none">{r.input}</div>
            </div>
          );
        const mark = marking?.kind === "marked" ? marking.marks[i] : undefined;
        const cls = mark ? `eqn boxed ${mark}` : unreadable.has(n) ? "eqn unreadable" : "eqn writing";
        const last = marking?.kind === "marked" && i === rows.length - 1;
        return (
          <div className="row" key={r.key}>
            <div className={cls} data-line={n} data-mark={mark ?? (unreadable.has(n) ? "unreadable" : "none")} onClick={r.onClick}>
              <span className="l">{r.lhs}</span>
              <span>{r.eq}</span>
              <span className="r">{r.rhs}</span>
            </div>
            {mark ? (
              <div className="mark">
                <Mark mark={mark} solved={last && marking.kind === "marked" && marking.solved} />
              </div>
            ) : unreadable.has(n) ? (
              <div className="mark">
                <span className="note">can&apos;t read this line</span>
              </div>
            ) : null}
          </div>
        );
      })}
      {extra}
    </div>
  );
}

/** Splits a line at its first "=" so the three cells can line up; a line with no "=" sits in the left cell. */
export function splitAtEquals(text: string): [string, string | null] {
  const i = text.indexOf("=");
  return i < 0 ? [text.trim(), null] : [text.slice(0, i).trim(), text.slice(i + 1).trim()];
}
