"use client";

import type { Pair } from "@mf/engine";
import Link from "next/link";
import { useRef, useState } from "react";
import { MAX_LINE_CHARS } from "../lib/limits";
import type { Marking } from "../lib/marks";
import { splitAtEquals } from "../lib/split";
import { canSubmitPair, markPair, pairNote } from "../lib/system-marks";
import { TwoLetters } from "./Letter";
import { Notebook } from "./Notebook";
import { TypedMath } from "./TypedMath";
import { type WorkRow, Working } from "./Working";

type Phase = "start" | "work" | "marked";

/**
 * Two equations, one column (M11): the pair at the top, the student's lines below it as written. Nothing is marked
 * before Submit. The tutor for two equations comes with SOE-FIX; until then a wrong line is crossed and the student
 * changes it.
 */
// @spec SOE-SCREEN
export function SystemFlow({ pair, seed }: { pair: Pair; seed: number }) {
  const [phase, setPhase] = useState<Phase>("start");
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [marking, setMarking] = useState<Marking | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLDivElement>(null);
  const solved = marking?.kind === "marked" && marking.solved;

  const focusInput = () => setTimeout(() => input.current?.focus(), 0);
  /** The working with the line being typed in its place. */
  const withDraft = (): string[] => (editing !== null ? lines.map((l, i) => (i === editing ? draft : l)) : [...lines, draft]).map((l) => l.trim()).filter(Boolean);

  const start = () => {
    setPhase("work");
    focusInput();
  };
  const commit = () => {
    setLines(withDraft());
    setDraft("");
    setEditing(null);
    setMarking(null);
    focusInput();
  };
  const edit = (i: number) => {
    // A line half typed when another is clicked is kept, not lost.
    const kept = withDraft();
    const at = editing !== null && !draft.trim() && i > editing ? i - 1 : i;
    setLines(kept);
    setDraft(kept[at] ?? "");
    setEditing(at);
    setMarking(null);
    setPhase("work");
    focusInput();
  };
  const submit = () => {
    const all = withDraft();
    const m = markPair(pair, all);
    setLines(all);
    setDraft("");
    setEditing(null);
    setMarking(m);
    if (m.kind === "unreadable") return focusInput();
    setPhase("marked");
    setTimeout(() => next.current?.querySelector<HTMLElement>("a, button")?.focus(), 0);
  };
  const keepGoing = () => {
    setMarking(null);
    start();
  };

  const field = (
    <input
      ref={input}
      className="line-input"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (draft.trim() || editing !== null) commit();
        }
        if (e.key === "Escape" && editing !== null) {
          setEditing(null);
          setDraft("");
          focusInput();
        }
      }}
      placeholder={editing !== null ? "" : lines.length ? "next line" : "first line"}
      maxLength={MAX_LINE_CHARS}
      autoComplete="off"
      spellCheck={false}
      aria-label={editing !== null ? `change line ${editing + 1}` : `line ${lines.length + 1}`}
    />
  );
  const row = (key: string, text: string): WorkRow => {
    const [l, r] = splitAtEquals(text);
    return { key, lhs: <TypedMath text={l} />, eq: r === null ? null : "=", rhs: r === null ? null : <TypedMath text={r} /> };
  };
  const rows: WorkRow[] = lines.map((t, i) =>
    phase === "work" && editing === i ? { key: `l${i}`, lhs: null, eq: null, rhs: null, input: field } : { ...row(`l${i}`, t), onClick: solved ? undefined : () => edit(i) },
  );
  if (phase === "work" && editing === null) rows.push({ key: "new", lhs: null, eq: null, rhs: null, input: field });

  const unreadable = marking?.kind === "unreadable" ? marking.lines.length : 0;
  const said = marking?.kind === "marked" ? (solved ? "Solved." : pairNote(marking)) : "";
  const controls =
    phase === "start" ? (
      <>
        <p className="note">
          Find <i>x</i> and <i>y</i>. Write one equation on each line. Type / for ÷ and * for ×. Submit when you have both; nothing is marked before that.
        </p>
        <div className="btnrow">
          <button className="btn primary" onClick={start}>Start</button>
        </div>
      </>
    ) : phase === "work" ? (
      <>
        <div className="btnrow">
          <button className="btn" onClick={commit} disabled={!draft.trim() && editing === null}>
            {editing !== null ? "Save line" : "Add line"}
          </button>
          <button className="btn primary" onClick={submit} disabled={!canSubmitPair(pair, withDraft())}>Submit</button>
        </div>
        <p className="note" role="status">
          {unreadable ? `${unreadable === 1 ? "The dashed line needs" : "The dashed lines need"} fixing. Click to change, then submit again.` : "Enter adds the line. Submit once you have x and y."}
        </p>
      </>
    ) : (
      <>
        {solved ? null : <p className="note">{said}</p>}
        <div className="btnrow">
          {solved ? (
            <Link className="btn primary" href={`/student?type=systems&seed=${seed + 1}`} style={{ textDecoration: "none" }}>New problem</Link>
          ) : (
            <button className="btn primary" onClick={keepGoing}>Keep going</button>
          )}
        </div>
      </>
    );

  return (
    <TwoLetters>
      <Notebook
        headLeft={<Link href="/">[ PROBLEM ]</Link>}
        headRight={phase === "start" ? "[ NEW ]" : phase === "work" ? `[ STEP ${(editing ?? lines.length) + 1} ]` : solved ? "[ SOLVED ]" : "[ MARKED ]"}
        leftLegend="YOUR WORKING"
        rightLegend=""
        left={
          <Working
            problem={pair.map((t, i) => row(`p${i}`, t))}
            rows={phase === "start" ? [] : rows}
            marking={marking}
            extra={
              <div className="controls" ref={next}>
                {controls}
                <p className="sr-only" aria-live="polite">{said}</p>
              </div>
            }
          />
        }
        right={null}
      />
    </TwoLetters>
  );
}
