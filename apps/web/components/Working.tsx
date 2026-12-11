"use client";

import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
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
export function Working({
  problem,
  rows,
  marking,
  extra,
}: {
  problem: WorkRow;
  rows: WorkRow[];
  marking: Marking | null;
  extra?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Fit: start at full size and step the maths down until every box, the = column and the marks fit on the page
  // (never below 14px; past that the working scrolls inside the page rather than spilling into the spiral).
  // Re-fits when the content changes, the page resizes, or the maths font finishes loading.
  const fitted = useRef("");
  const fit = (force: boolean) => {
    const el = ref.current;
    if (!el) return;
    const sig = `${el.textContent}|${el.clientWidth}|${marking?.kind ?? ""}`;
    if (!force && sig === fitted.current) return;
    fitted.current = sig;
    let size = 26;
    el.style.setProperty("--eq-size", `${size}px`);
    while (el.scrollWidth > el.clientWidth + 1 && size > 14) el.style.setProperty("--eq-size", `${--size}px`);
  };
  useLayoutEffect(() => fit(false));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => fit(false));
    ro.observe(el);
    void document.fonts?.ready.then(() => fit(true));
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unreadable = new Set(marking?.kind === "unreadable" ? marking.lines : []);
  const noEquals = new Set(marking?.kind === "unreadable" ? marking.noEquals : []);
  const otherLetter = new Set(marking?.kind === "unreadable" ? marking.otherLetter : []);
  return (
    <div className="work" data-testid="working" ref={ref}>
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
        const last = marking?.kind === "marked" && i === rows.length - 1;
        // S-COLOURS: an all-correct last line gets the tick and SOLVED, with no box around it.
        const solvedLine = last && marking.kind === "marked" && marking.solved;
        const cls = mark ? `eqn boxed ${mark}${solvedLine ? " solved-line" : ""}` : unreadable.has(n) ? "eqn unreadable" : "eqn writing";
        return (
          <div className="row" key={r.key}>
            <div
              className={cls}
              data-line={n}
              data-mark={mark ?? (unreadable.has(n) ? "unreadable" : "none")}
              onClick={r.onClick}
              {...(r.onClick
                ? {
                    role: "button",
                    tabIndex: 0,
                    onKeyDown: (e: { key: string; preventDefault(): void }) => {
                      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); r.onClick!(); }
                    },
                  }
                : {})}
            >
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
                <span className="note">{otherLetter.has(n) ? "use x for the unknown" : noEquals.has(n) ? "this line needs an = sign" : "can\u2019t read this line"}</span>
              </div>
            ) : null}
          </div>
        );
      })}
      {extra}
    </div>
  );
}
