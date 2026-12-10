"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { type Marking, markWorking } from "../lib/marks";
import { Notebook } from "./Notebook";
import { TypedMath } from "./TypedMath";
import { type WorkRow, Working, splitAtEquals } from "./Working";

type Phase = "start" | "work" | "marked";

const typedRow = (key: string, text: string, onClick?: () => void): WorkRow => {
  const [l, r] = splitAtEquals(text);
  return { key, lhs: <TypedMath text={l} />, eq: r === null ? null : "=", rhs: r === null ? null : <TypedMath text={r} />, onClick };
};

/**
 * "Test as student": new problem + Start, then typed working with no marking (S-WORK), then Submit marks
 * every line (S-SUBMIT, S-COLOURS). Typed only; no handwriting (S-TYPED).
 */
// @spec S-WORK
export function StudentFlow({ problem, seed }: { problem: string; seed: number }) {
  const [phase, setPhase] = useState<Phase>("start");
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [marking, setMarking] = useState<Marking | null>(null);
  const input = useRef<HTMLInputElement>(null);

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
    if (phase !== "work") return;
    setEditing(i);
    setDraft(lines[i] ?? "");
    focus();
  };
  const submit = () => {
    const all = draft.trim() ? (editing !== null ? lines.map((l, i) => (i === editing ? draft.trim() : l)) : [...lines, draft.trim()]) : lines;
    setLines(all);
    setDraft("");
    setEditing(null);
    const m = markWorking(problem, all);
    setMarking(m);
    if (m.kind === "marked") setPhase("marked");
    else focus();
  };

  const [pl, pr] = splitAtEquals(problem);
  const problemRow: WorkRow = { key: "p", lhs: <TypedMath text={pl} />, eq: "=", rhs: <TypedMath text={pr ?? ""} /> };
  const rows = phase === "start" ? [] : lines.map((t, i) => typedRow(`l${i}`, t, () => edit(i)));
  const unreadable = marking?.kind === "unreadable" ? marking.lines : [];
  const solved = marking?.kind === "marked" && marking.solved;

  const right =
    phase === "start" ? (
      <>
        <p className="prompt">Solve for <i>x</i>. Write one step per line.</p>
        <p className="note">Nothing is marked until you submit.</p>
        <button className="btn primary push" style={{ alignSelf: "flex-start" }} onClick={() => { setPhase("work"); focus(); }}>
          Start
        </button>
      </>
    ) : phase === "work" ? (
      <>
        <label className="field">
          <span className="label">{editing !== null ? `[ CHANGE LINE ${editing + 1} ]` : `[ LINE ${lines.length + 1} ]`}</span>
          <input
            ref={input}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); commit(); }
              if (e.key === "Escape" && editing !== null) { setEditing(null); setDraft(""); }
            }}
            placeholder="e.g. 4x − 2x = 19 − 7"
            autoComplete="off"
            maxLength={36}
            spellCheck={false}
            aria-label="next line of working"
          />
        </label>
        <div className="btnrow">
          <button className="btn" onClick={commit} disabled={!draft.trim() && editing === null}>
            {editing !== null ? "Save line" : "Add line"}
          </button>
        </div>
        {unreadable.length ? (
          <p className="note" role="status">
            {unreadable.length === 1 ? `Line ${unreadable[0]} can't be read.` : `Lines ${unreadable.join(", ")} can't be read.`} Click it to fix it, then submit again.
          </p>
        ) : (
          <p className="note">Press Enter to add a line. Click a line to change it.</p>
        )}
        <button className="btn primary push" style={{ alignSelf: "flex-start" }} onClick={submit} disabled={lines.length === 0 && !draft.trim()}>
          Submit
        </button>
      </>
    ) : (
      <>
        {solved ? (
          <>
            <p className="prompt">Solved.</p>
            <Link className="btn primary push" href={`/student?seed=${seed + 1}`} style={{ alignSelf: "flex-start", textDecoration: "none" }}>
              New problem
            </Link>
          </>
        ) : (
          <>
            <p className="prompt">{marking?.kind === "marked" && marking.firstMistake !== null ? "Find the line marked with the orange cross." : "Every step is right so far. Keep going until you reach x = a number."}</p>
            <p className="note">Your working stays as it is. Change any line, or add more, then submit again.</p>
            <button className="btn primary push" style={{ alignSelf: "flex-start" }} onClick={() => { setPhase("work"); focus(); }}>
              Fix my working
            </button>
          </>
        )}
      </>
    );

  return (
    <Notebook
      headLeft={<Link href="/">[ PROBLEM ]</Link>}
      headRight={phase === "work" ? `[ STEP ${editing !== null ? editing + 1 : lines.length + 1} ]` : phase === "marked" ? "[ MARKED ]" : "[ NEW ]"}
      leftLegend="YOUR WORKING"
      rightLegend={phase === "start" ? "NEW PROBLEM" : phase === "work" ? "WRITE" : "NEXT"}
      left={<Working problem={problemRow} rows={rows} marking={marking} />}
      right={right}
    />
  );
}
