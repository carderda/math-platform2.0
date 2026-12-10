"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { type Marking, markWorking } from "../lib/marks";
import { Notebook } from "./Notebook";
import { TypedMath } from "./TypedMath";
import { type WorkRow, Working, splitAtEquals } from "./Working";

type Phase = "start" | "work" | "marked";

/**
 * "Test as student", all on the left page: problem + Start, then the student types straight onto the next
 * line with no marking (S-WORK); Add line / Submit sit under it; Submit marks every line (S-SUBMIT, S-COLOURS).
 * Typed only; no handwriting (S-TYPED).
 */
// @spec S-WORK
export function StudentFlow({ problem, seed }: { problem: string; seed: number }) {
  const [phase, setPhase] = useState<Phase>("start");
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [marking, setMarking] = useState<Marking | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const solved = marking?.kind === "marked" && marking.solved;
  const focus = () => setTimeout(() => input.current?.focus(), 0);

  const commit = () => {
    const t = draft.trim();
    if (editing !== null) {
      setLines((ls) => (t ? ls.map((l, i) => (i === editing ? t : l)) : ls.filter((_, i) => i !== editing)));
      setEditing(null);
    } else if (t) setLines((ls) => [...ls, t]);
    setDraft("");
    setMarking(null);
    focus();
  };
  const edit = (i: number) => {
    if (phase === "start" || solved) return;
    setPhase("work");
    setEditing(i);
    setDraft(lines[i] ?? "");
    focus();
  };
  const submit = () => {
    const t = draft.trim();
    const all = editing !== null ? lines.map((l, i) => (i === editing ? t : l)).filter(Boolean) : t ? [...lines, t] : lines;
    setLines(all);
    setDraft("");
    setEditing(null);
    const m = markWorking(problem, all);
    setMarking(m);
    if (m.kind === "marked") setPhase("marked");
    else focus();
  };

  const field = (
    <input
      ref={input}
      className="line-input"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); commit(); }
        if (e.key === "Escape" && editing !== null) { setEditing(null); setDraft(""); }
      }}
      placeholder={editing !== null ? "" : lines.length ? "next line" : "first line, e.g. 4x − 2x = 19 − 7"}
      maxLength={36}
      autoComplete="off"
      spellCheck={false}
      aria-label={editing !== null ? `change line ${editing + 1}` : `line ${lines.length + 1}`}
    />
  );

  const [pl, pr] = splitAtEquals(problem);
  const problemRow: WorkRow = { key: "p", lhs: <TypedMath text={pl} />, eq: "=", rhs: <TypedMath text={pr ?? ""} /> };
  const rows: WorkRow[] =
    phase === "start"
      ? []
      : lines.map((t, i) => {
          if (phase === "work" && editing === i) return { key: `l${i}`, lhs: null, eq: null, rhs: null, input: field };
          const [l, r] = splitAtEquals(t);
          return { key: `l${i}`, lhs: <TypedMath text={l} />, eq: r === null ? null : "=", rhs: r === null ? null : <TypedMath text={r} />, onClick: () => edit(i) };
        });
  if (phase === "work" && editing === null) rows.push({ key: "new", lhs: null, eq: null, rhs: null, input: field });

  const unreadable = marking?.kind === "unreadable" ? marking.lines : [];
  const controls =
    phase === "start" ? (
      <>
        <p className="note">Solve for <i>x</i>, one step per line. Nothing is marked until you submit.</p>
        <div className="btnrow">
          <button className="btn primary" onClick={() => { setPhase("work"); focus(); }}>Start</button>
        </div>
      </>
    ) : phase === "work" ? (
      <>
        <div className="btnrow">
          <button className="btn" onClick={commit} disabled={!draft.trim() && editing === null}>
            {editing !== null ? "Save line" : "Add line"}
          </button>
          <button className="btn primary" onClick={submit} disabled={lines.length === 0 && !draft.trim()}>Submit</button>
        </div>
        <p className="note" role="status">
          {unreadable.length
            ? `${unreadable.length === 1 ? `Line ${unreadable[0]} can't` : `Lines ${unreadable.join(", ")} can't`} be read. Click it to fix it, then submit again.`
            : "Enter adds the line. Click any line to change it."}
        </p>
      </>
    ) : solved ? (
      <>
        <div className="btnrow">
          <Link className="btn primary" href={`/student?seed=${seed + 1}`} style={{ textDecoration: "none" }}>New problem</Link>
        </div>
      </>
    ) : (
      <>
        <div className="btnrow">
          <button className="btn primary" onClick={() => { setPhase("work"); focus(); }}>Fix my working</button>
        </div>
        <p className="note">
          {marking?.kind === "marked" && marking.firstMistake !== null
            ? "Find what went wrong on the line with the orange cross. Click any line to change it."
            : "Every step is right so far. Keep going until you reach x = a number."}
        </p>
      </>
    );

  return (
    <Notebook
      headLeft={<Link href="/">[ PROBLEM ]</Link>}
      headRight={phase === "work" ? `[ STEP ${editing !== null ? editing + 1 : lines.length + 1} ]` : phase === "marked" ? (solved ? "[ SOLVED ]" : "[ MARKED ]") : "[ NEW ]"}
      leftLegend="YOUR WORKING"
      rightLegend=""
      left={<Working problem={problemRow} rows={rows} marking={marking} extra={<div className="controls">{controls}</div>} />}
      right={null}
    />
  );
}
