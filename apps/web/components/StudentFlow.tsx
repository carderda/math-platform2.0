"use client";

import Link from "next/link";
import { letterOf, nameLetter, swapLetter } from "@mf/engine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Attempt, lastLabel, recordAttempt, withLabel } from "../lib/attempts";
import { type Marking, canSubmitAfter, fixedNote, isOpLine, markWorking, previousEquation, workingLines } from "../lib/marks";
import { stateNote } from "../lib/step-wording";
import { MAX_LINE_CHARS } from "../lib/limits";
import { afterParam } from "../lib/problems";
import { splitAtEquals } from "../lib/split";
import { type Fixed, applyMove, planFor, rewriteFrom, truthOf } from "../lib/tutor";
import { LetterProvider } from "./Letter";
import { Notebook } from "./Notebook";
import { Tutor, type TutorStep } from "./Tutor";
import { pieceRow } from "./MathPiece";
import { opRow } from "./OpRow";
import { QuickerWay } from "./QuickerWay";
import { TypedMath } from "./TypedMath";
import { type WorkRow, Working } from "./Working";

type Phase = "start" | "work" | "marked";

const FADE_OUT_MS = 550;
const FADE_IN_MS = 1400;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * "Test as student". The left page is the working: problem + Start, then the student types straight onto the next
 * line with no marking (S-WORK); Submit marks every line (S-SUBMIT, S-COLOURS). On a mistake the right page
 * becomes the tutor (S-GUIDED): find the wrong term, fix it; the line is fixed and the lines below erased
 * (S-AUTOFIX), and the student carries on. Typed only; no handwriting (S-TYPED).
 */
// @spec S-WORK
/** What a class tab tells the teacher (M4); the flow itself stays the same. */
export interface FlowReport {
  lines: string[];
  attempts: Attempt[];
  tutorOpen: boolean;
  solved: boolean;
}

export function StudentFlow({
  problem: asked,
  seed,
  helpAt,
  onReport,
  onTutorEvent,
  next,
  title,
}: {
  problem: string;
  seed: number;
  /** T-PUSH: the teacher pressed Help at this time; the tutor opens on the first crossed line, even mid-working. */
  helpAt?: number;
  onReport?: (r: FlowReport) => void;
  /** What the student does in the tutor, in plain words, for the teacher's live view. */
  onTutorEvent?: (say: string) => void;
  /** Replaces "New problem" (a class worksheet goes to its next question). */
  next?: { label: string; onClick: () => void };
  title?: string;
}) {
  // V-SCREENS: everything below works in x, as the grader does. The question's letter is swapped in where the student
  // types and reads (LetterProvider), and back again for whatever leaves this component.
  const letter = useMemo(() => letterOf(asked), [asked]);
  const swap = useCallback((t: string) => swapLetter(t, letter), [letter]);
  const say = (t: string) => nameLetter(t, letter);
  const problem = swap(asked);
  const [phase, setPhase] = useState<Phase>("start");
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [marking, setMarking] = useState<Marking | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [label, setLabel] = useState<string | null | undefined>(undefined);
  const [step, setStep] = useState<TutorStep>("find");
  const [fading, setFading] = useState<Fixed | null>(null);
  const [fresh, setFresh] = useState<{ index: number; fixed: Fixed } | null>(null);
  /** After an auto-fix, "Fixed. Carry on from here." stays until the student writes or changes a line. */
  const [carryOn, setCarryOn] = useState(false);
  /** G-KEEP: the line opened at a gap, so its field asks the gap's question. */
  const [gapAt, setGapAt] = useState<number | null>(null);
  /** S-KEYS: the outcome of the last Submit, in words, for the live region. */
  const [said, setSaid] = useState("");
  const rightPage = useRef<HTMLDivElement>(null);
  const leftControls = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const asking = useRef(0);
  const [round, setRound] = useState(0);

  const solved = marking?.kind === "marked" && marking.solved;
  // S-WORK: nothing is marked on screen until Submit. In a class, ClassStudent runs the silent check on the reported lines.
  const focus = () => setTimeout(() => input.current?.focus(), 0);

  const plan = useMemo(
    () => (phase === "marked" && marking?.kind === "marked" && !marking.solved ? planFor(problem, lines, marking) : null),
    [phase, marking, problem, lines],
  );

  useEffect(() => {
    onReport?.({ lines: lines.map(swap), attempts: attempts.map((a) => ({ ...a, lines: a.lines.map(swap) })), tutorOpen: !!plan, solved: !!solved });
  }, [lines, attempts, plan, solved, onReport, swap]);

  const commit = () => {
    const t = draft.trim();
    if (editing !== null) {
      setLines((ls) => (t ? ls.map((l, i) => (i === editing ? t : l)) : ls.filter((_, i) => i !== editing)));
      setEditing(null);
    } else if (t) setLines((ls) => [...ls, t]);
    setDraft(""); setCarryOn(false);
    setMarking(null);
    setGapAt(null);
    focus();
  };
  /** G-MOVE: clicking a gap opens an empty line there for the missing both-sides row. */
  const insertAt = (i: number) => {
    if (solved || plan) return;
    setLines((ls) => [...ls.slice(0, i), "", ...ls.slice(i)]);
    setMarking(null);
    setPhase("work");
    setEditing(i);
    setDraft("");
    setGapAt(i);
    focus();
  };
  const edit = (i: number) => {
    if (phase === "start" || solved || plan) return; // no escape from the tutor
    setPhase("work");
    setEditing(i);
    setDraft(lines[i] ?? "");
    focus();
  };

  /** S-LABEL: ask the classifier at Submit; the student is on Find it meanwhile. */
  const ask = (all: string[], n: number) => {
    const id = ++asking.current;
    setLabel(undefined);
    const land = (l: string | null) => {
      setAttempts((as) => withLabel(as, n, l));
      if (asking.current === id) setLabel(l);
    };
    fetch("/api/classify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ problem: asked, lines: workingLines(all).map(swap) }) })
      .then((r) => r.json())
      .then((o: { label?: string | null }) => land(typeof o.label === "string" ? o.label : null))
      .catch(() => land(null));
  };

  /** `draftToo`: a Help from the teacher marks only the lines already written, never a half-typed one. */
  const submit = (draftToo = true) => {
    const t = draftToo ? draft.trim() : "";
    const all = !draftToo ? workingLines(lines) : editing !== null ? lines.map((l, i) => (i === editing ? t : l)).filter(Boolean) : t ? [...lines, t] : lines;
    if (all.length === 0) return;
    setLines(all);
    setDraft(""); setCarryOn(false);
    setEditing(null);
    setGapAt(null);
    setFresh(null);
    const m = markWorking(problem, all, letter);
    setMarking(m);
    setSaid(say(outcome(m, all)));
    if (m.kind !== "marked") return focus();
    setPhase("marked");
    setStep("find");
    setRound((r) => r + 1);
    // Submitting the same working again is not a new attempt.
    const last = attempts[attempts.length - 1];
    const same = last && last.lines.join("\n") === all.map((l) => l.trim()).filter(Boolean).join("\n");
    const next = same ? attempts : recordAttempt(attempts, all, m);
    setAttempts(next);
    if (m.firstCrossed !== null) ask(all, next.length); // G-ONE: whatever the screen crosses gets its label
  };

  // T-PUSH: Help from the teacher opens the tutor now, as if the student had pressed Submit.
  const submitNow = useRef(submit);
  submitNow.current = submit;
  const linesNow = useRef(lines);
  linesNow.current = lines;
  const tutorUp = useRef(false);
  tutorUp.current = !!plan;
  useEffect(() => {
    if (!helpAt || tutorUp.current) return;
    // Only open the tutor if there is still a mistake; otherwise tell the teacher and leave the student alone.
    const m = markWorking(problem, linesNow.current);
    if (m.kind === "marked" && m.firstCrossed !== null) submitNow.current(false);
    else onTutorEvent?.("Already fixed it");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [helpAt]);

  const onFix = (fixed: Fixed) => {
    if (!plan) return;
    onTutorEvent?.("Fixed the line, carrying on");
    const apply = () => {
      setLines([...lines.slice(0, plan.line - 1), fixed.line]);
      setMarking(null);
      setFading(null);
      setPhase("work");
      setFresh({ index: plan.line - 1, fixed });
      setCarryOn(true);
      setTimeout(() => setFresh((f) => (f?.fixed === fixed ? null : f)), FADE_IN_MS);
      focus();
    };
    if (reducedMotion()) return apply();
    setFading(fixed);
    setTimeout(apply, FADE_OUT_MS);
  };
  /** G-UNDO: the right move typed; the row and the line under it are rewritten, the rest erased. */
  const onMove = () => {
    if (!plan || plan.kind !== "move") return;
    onTutorEvent?.("Fixed the move, carrying on");
    setLines(applyMove(problem, lines, plan));
    setMarking(null);
    setPhase("work");
    setCarryOn(true);
    focus();
  };
  const onRewrite = () => {
    if (!plan) return;
    onTutorEvent?.("Rewriting the line");
    const kept = rewriteFrom(lines, plan);
    setLines(kept);
    setMarking(null);
    setPhase("work");
    setEditing(plan.line - 1);
    setDraft(kept[plan.line - 1] ?? "");
    focus();
  };
  const onStep = useCallback((s: TutorStep) => setStep(s), []);
  // S-KEYS: after Submit, focus goes to what comes next: the tutor if it opened, else the button under the work.
  useEffect(() => {
    if (phase !== "marked") return;
    const t = setTimeout(() => {
      const target = rightPage.current?.querySelector<HTMLElement>("button:not([disabled]), input") ?? leftControls.current?.querySelector<HTMLElement>("a, button");
      target?.focus();
    }, 0);
    return () => clearTimeout(t);
  }, [phase, round]);

  const field = (
    <input
      ref={input}
      className="line-input"
      value={swap(draft)}
      onChange={(e) => setDraft(swap(e.target.value))}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); commit(); }
        if (e.key === "Escape" && editing !== null) { setEditing(null); setDraft(""); }
      }}
      placeholder={editing !== null ? (editing === gapAt ? say("what you did to both sides, e.g. −2x −2x") : "") : lines.length ? "next line" : say("first line, e.g. −2x −2x")}
      autoFocus
      maxLength={MAX_LINE_CHARS}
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
          if (fading && plan && i === plan.line - 1) return pieceRow(`l${i}`, t, fading.from.start, fading.from.end, "fade-out");
          if (fresh && i === fresh.index && t === fresh.fixed.line) return { ...pieceRow(`l${i}`, t, fresh.fixed.start, fresh.fixed.end, "fade-in"), onClick: () => edit(i) };
          if (isOpLine(t)) return { ...opRow(`l${i}`, previousEquation(problem, lines, i + 1), t), onClick: solved || plan ? undefined : () => edit(i) };
          const [l, r] = splitAtEquals(t);
          return {
            key: `l${i}`,
            lhs: <TypedMath text={l} />,
            eq: r === null ? null : "=",
            rhs: r === null ? null : <TypedMath text={r} />,
            onClick: solved || plan ? undefined : () => edit(i),
          };
        });
  if (phase === "work" && editing === null) rows.push({ key: "new", lhs: null, eq: null, rhs: null, input: field });

  const unreadable = marking?.kind === "unreadable" ? marking.lines : [];
  const after = afterParam(lastLabel(attempts));
  // G-UNFINISHED: the working as it would be submitted now (the draft counts).
  const lastLines = editing !== null ? lines.map((l, i) => (i === editing ? draft : l)) : [...lines, draft];
  const controls =
    phase === "start" ? (
      <>
        <p className="note">Solve for <i>{letter}</i>. Write what you do to each side on its own line (e.g. −2{letter} −2{letter}), then the new equation. Type / for ÷ and * for ×. If the {letter} terms cancel, finish with <i>no solution</i> or <i>all {letter}</i>. Submit when you reach the answer; nothing is marked before that.</p>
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
          <button className="btn primary" onClick={() => submit()} disabled={!canSubmitAfter(lastLines)}>
            Submit
          </button>
        </div>
        <p className="note" role="status">
          {unreadable.length
            ? `${unreadable.length === 1 ? "The dashed line needs fixing" : "The dashed lines need fixing"}. Click to change, then submit again.`
            : carryOn
              ? fixedNote(lastLines)
              : say("Enter adds the line. Write what you do to each side on its own line, e.g. −2x −2x.")}
        </p>
      </>
    ) : solved && next ? (
      <>
        {marking?.kind === "marked" && marking.tip ? <QuickerWay tip={marking.tip} /> : null}
        <div className="btnrow">
          <button className="btn primary" onClick={next.onClick}>{next.label}</button>
        </div>
      </>
    ) : solved ? (
      <>
      {marking?.kind === "marked" && marking.tip ? <QuickerWay tip={marking.tip} /> : null}
      <div className="btnrow">
        <Link className="btn primary" href={`/student?seed=${seed + 1}${after ? `&after=${after}` : ""}${letter === "x" ? "" : `&letter=${letter}`}`} style={{ textDecoration: "none" }}>
          New problem
        </Link>
      </div>
      </>
    ) : plan ? (
      <p className="note">Work it out on the right page.</p>
    ) : (
      <>
        <div className="btnrow">
          <button className="btn primary" onClick={() => { setMarking(null); setPhase("work"); focus(); }}>Keep going</button>
        </div>
        <p className="note" role="status">{marking?.kind === "marked" ? say(stateNote(marking, lines)) : null}</p>
      </>
    );

  // G-NONE rev 2: after a numbers-only line the tutor talks it through rather than asking for a rewrite.
  const legend = plan ? (plan.kind === "rewrite" ? (truthOf(plan.prev) !== null ? "THINK IT THROUGH" : "REWRITE IT") : plan.kind === "move" ? "UNDO IT" : step === "fix" ? "FIX IT" : "FIND IT") : "";
  return (
    <LetterProvider letter={letter}>
    <Notebook
      headLeft={<Link href="/">{title ?? "[ PROBLEM ]"}</Link>}
      headRight={
        phase === "work" ? `[ STEP ${editing !== null ? editing + 1 : lines.length + 1} ]` : phase === "marked" ? (solved ? "[ SOLVED ]" : plan ? "[ TUTOR ]" : "[ MARKED ]") : "[ NEW ]"
      }
      leftLegend="YOUR WORKING"
      rightLegend={legend}
      left={
        <Working
          problem={problemRow}
          rows={rows}
          marking={marking}
          onGap={insertAt}
          extra={
            <div className="controls" ref={leftControls}>
              {controls}
              {/* S-KEYS: the outcome of Submit, read out once */}
              <p className="sr-only" aria-live="polite">{said}</p>
            </div>
          }
        />
      }
      right={plan ? <div ref={rightPage} className="tut-page"><Tutor key={round} plan={plan} label={label} onFix={onFix} onMove={onMove} onRewrite={onRewrite} onStep={onStep} onEvent={onTutorEvent} /></div> : null}
    />
    </LetterProvider>
  );
}

/** S-KEYS: what Submit found, in one sentence for a screen reader. */
function outcome(m: Marking, lines: readonly string[]): string {
  if (m.kind === "unreadable") return m.lines.length === 1 ? `Line ${m.lines[0]} can't be read.` : `Lines ${m.lines.join(", ")} can't be read.`;
  if (m.solved) return "Solved.";
  if (m.firstCrossed !== null) return `Line ${m.firstCrossed} is marked wrong. The tutor is on the right page.`;
  return stateNote(m, lines);
}
