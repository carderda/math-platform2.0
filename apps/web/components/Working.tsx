"use client";

import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import type { LineMark, Marking } from "../lib/marks";
import { useLetter } from "./Letter";
import { Mark } from "./Marks";
import { TypedMath } from "./TypedMath";

export interface WorkRow {
  key: string;
  /** Left side, "=", right side: three cells so every "=" shares one column. */
  lhs: ReactNode;
  eq: ReactNode;
  rhs: ReactNode;
  /** Typing in place: the row is a text field on the writing line instead of the three cells. */
  input?: ReactNode;
  onClick?: () => void;
  /** A both-sides row (SPEC 2a): slim, unboxed, its own small mark. */
  op?: boolean;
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
  onGap,
}: {
  /** The question; two rows for a pair of equations (M11), numbered with a brace. */
  problem: WorkRow | readonly WorkRow[];
  rows: WorkRow[];
  marking: Marking | null;
  extra?: ReactNode;
  /** G-MOVE: the student clicked the gap above line i (0-based) to write the missing row there. */
  onGap?: (i: number) => void;
}) {
  const { letter, say } = useLetter();
  const ref = useRef<HTMLDivElement>(null);
  // Fit: start at full size and step the maths down until every box, the = column and the marks fit on the page
  // (never below 14px; past that the working scrolls inside the page rather than spilling into the spiral).
  // Re-fits when the content changes, the page resizes, or the maths font finishes loading.
  const given = Array.isArray(problem) ? (problem as readonly WorkRow[]) : [problem as WorkRow];
  const pair = given.length > 1;
  const fitted = useRef("");
  const fit = (force: boolean) => {
    const el = ref.current;
    if (!el) return;
    const sig = `${el.textContent}|${el.clientWidth}|${marking?.kind ?? ""}`;
    if (!force && sig === fitted.current) return;
    fitted.current = sig;
    const shrinkTo = (least: number) => {
      let size = 26;
      el.style.setProperty("--eq-size", `${size}px`);
      while (el.scrollWidth > el.clientWidth + 1 && size > least) el.style.setProperty("--eq-size", `${--size}px`);
      return el.scrollWidth <= el.clientWidth + 1;
    };
    // SOE-SCREEN: with two equations the marks move under the lines before the maths goes below 20px.
    // Only a line too long even then shrinks further (Carson, 17 Dec 2026).
    el.classList.remove("stacked");
    if (pair) {
      if (shrinkTo(20)) return;
      el.classList.add("stacked");
    }
    shrinkTo(14);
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

  const marks = marking?.kind === "marked" ? marking.marks : [];
  // A wrong both-sides row and the line written from it are one mistake (Carson, 11 Dec 2026): one red box round
  // both, one plain ✕. `groupWith[i]` is the line index the row at i is boxed with (itself if no line follows).
  const BAD_ROW = new Set(["op-one-side", "op-mismatch", "op-invalid", "op-wrong-op"]);
  const inGroup = new Map<number, number>();
  rows.forEach((r, i) => {
    if (!r.op || !BAD_ROW.has(marks[i] ?? "")) return;
    inGroup.set(i, i);
    const next = rows[i + 1];
    if (next && !next.op && !next.input && !(marking?.kind === "marked" && marking.gaps[i + 1])) inGroup.set(i + 1, i);
  });
  const unreadable = new Set(marking?.kind === "unreadable" ? marking.lines : []);
  const why = (n: number): string => (marking?.kind === "unreadable" ? (marking.why[n - 1] ?? "can’t read this line") : "can’t read this line");
  return (
    <div className={pair ? "work pair" : "work"} data-testid="working" ref={ref}>
      {given.map((p, i) => (
        <div className="row" key={p.key}>
          <div className="eqn given" data-line="0">
            {pair ? <span className="eq-no">({i + 1})</span> : null}
            {pair && i === 0 ? <span className="brace" aria-hidden="true" /> : null}
            <span className="l">{p.lhs}</span>
            <span>{p.eq}</span>
            <span className="r">{p.rhs}</span>
          </div>
        </div>
      ))}
      {rows.map((r, i) => {
        const n = i + 1;
        if (inGroup.has(i)) {
          if (inGroup.get(i) !== i) return null; // drawn inside the group that starts at its row
          const members = rows.flatMap((m, j) => (inGroup.get(j) === i ? [{ m, j }] : []));
          const gap = marking?.kind === "marked" && marking.gaps[i] ? (
            <div className="row" key={`gap${r.key}`}>
              <GapNote skipped={marking.skipped[i] ?? 1} onClick={onGap ? () => onGap(i) : undefined} />
            </div>
          ) : null;
          return [
            gap,
            <div className="row" key={`grp${r.key}`}>
              <div className="opgroup" data-group={n} data-mark="op-group">
                {members.map(({ m, j }) => (
                  <div
                    key={m.key}
                    className={`eqn ${m.op ? "opline" : "ingroup"}`}
                    data-line={j + 1}
                    data-mark={marks[j] ?? "none"}
                    onClick={m.onClick}
                    {...lineKeys(m.onClick, marks[j])}
                  >
                    <span className="l">{m.lhs}</span>
                    <span>{m.eq}</span>
                    <span className="r">{m.rhs}</span>
                    <Verdict mark={marks[j]} />
                  </div>
                ))}
              </div>
              <div className="mark"><Mark mark="mistake" /></div>
            </div>,
          ];
        }
        if (r.input)
          return (
            <div className="row" key={r.key}>
              <div className="eqn writing typing" data-line={n} data-mark="none">{r.input}</div>
            </div>
          );
        const mark = marking?.kind === "marked" ? marking.marks[i] : undefined;
        const last = marking?.kind === "marked" && i === rows.length - 1;
        const gap = marking?.kind === "marked" && marking.gaps[i] ? (
          <div className="row" key={`gap${r.key}`}>
            <GapNote skipped={marking.skipped[i] ?? 1} onClick={onGap ? () => onGap(i) : undefined} />
          </div>
        ) : null;
        if (r.op)
          return [
            gap,
            <div className="row" key={r.key}>
              <div
                className={`eqn opline${mark ? ` ${mark}` : ""}${unreadable.has(n) ? " unreadable" : ""}`}
                data-line={n}
                data-mark={mark ?? (unreadable.has(n) ? "unreadable" : "none")}
                onClick={r.onClick}
                {...lineKeys(r.onClick, mark)}
              >
                <span className="l">{r.lhs}</span>
                <span>{r.eq}</span>
                <span className="r">{r.rhs}</span>
                <Verdict mark={mark} />
              </div>
              {mark && mark !== "op-ok" ? <div className="mark small"><Mark mark={mark} /></div> : unreadable.has(n) ? <div className="mark"><span className="note">{why(n)}</span></div> : null}
            </div>,
          ];
        // S-COLOURS: an all-correct last line gets the tick and SOLVED, with no box around it.
        const solvedLine = last && marking.kind === "marked" && marking.solved;
        const cls = mark ? `eqn boxed ${mark}${solvedLine ? " solved-line" : ""}` : unreadable.has(n) ? "eqn unreadable" : "eqn writing";
        return [gap, (
          <div className="row" key={r.key}>
            <div
              className={cls}
              data-line={n}
              data-mark={mark ?? (unreadable.has(n) ? "unreadable" : "none")}
              onClick={r.onClick}
              {...lineKeys(r.onClick, mark)}
            >
              <span className="l">{r.lhs}</span>
              <span>{r.eq}</span>
              <span className="r">{r.rhs}</span>
              <Verdict mark={mark} />
            </div>
            {mark ? (
              <div className="mark">
                <Mark mark={mark} solved={last && marking.kind === "marked" && marking.solved} />
              </div>
            ) : unreadable.has(n) ? (
              <div className="mark">
                <span className="note">{why(n)}</span>
              </div>
            ) : null}
          </div>
        )];
      })}
      {marking?.kind === "marked" && (marking.state === "unfinished" || marking.state === "simplify") ? (
        <div className="row">
          {marking.needs === "words" ? (
            // G-NONE: no x left; what's missing is the answer in words.
            <div className="eqn ghostline words" data-ghost aria-label={say("the next line: what this tells you about x")}>
              <span className="ghost-ask">? What does this line tell you about <i>{letter}</i>?</span>
            </div>
          ) : (
            <div className="eqn ghostline" data-ghost aria-label={say(`the next line: ${marking.needs} on its own`)}>
              <span className="l"><TypedMath text={marking.needs} /></span>
              <span>=</span>
              <span className="r">?</span>
            </div>
          )}
          <div className="mark"><span className="chip go">{marking.state === "simplify" ? "SIMPLIFY" : "NOT FINISHED"}</span></div>
        </div>
      ) : null}
      {extra}
    </div>
  );
}

/** G-MOVE: a right line with a move on both sides not written; one move or several. */
// @spec G-MOVE
function GapNote({ skipped, onClick }: { skipped: number; onClick?: () => void }) {
  const say = skipped > 1 ? "? MISSING STEPS: SHOW HOW YOU GOT HERE" : "? WHAT DID YOU DO TO BOTH SIDES?";
  return onClick ? (
    <button type="button" className="gapnote" data-gap onClick={onClick}>{say}</button>
  ) : (
    <div className="gapnote" data-gap>{say}</div>
  );
}

/** S-KEYS: a clickable line is a button; a marked line is still a tab stop, so its verdict can be heard. */
function lineKeys(onClick: (() => void) | undefined, mark: LineMark | undefined) {
  if (onClick)
    return {
      role: "button",
      tabIndex: 0,
      onKeyDown: (e: { key: string; preventDefault(): void }) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      },
    };
  return mark ? { tabIndex: 0 } : {};
}

const VERDICT: Record<LineMark, string> = {
  correct: "right",
  follow: "right step, from an earlier mistake",
  mistake: "mistake",
  "op-ok": "right",
  "op-extra": "extra move",
  "op-one-side": "done to one side only",
  "op-mismatch": "not the same on both sides",
  "op-invalid": "not a move you can do",
  "op-wrong-op": "wrong opposite",
};

/** S-KEYS: the verdict in words, for a screen reader only (the page shows it as the mark). */
function Verdict({ mark }: { mark: LineMark | undefined }) {
  return mark ? <span className="sr-only">, {VERDICT[mark]}</span> : null;
}
