"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type ClassMsg, openClass } from "../lib/class-channel";
import type { AttemptView, Help, Slip, StudentView } from "../lib/classroom";
import { expectedBefore, letterOf, swapLetter } from "@mf/engine";
import { markWorking, previousEquation } from "../lib/marks";
import { type FlowReport, StudentFlow } from "./StudentFlow";

const once = (key: string, make: () => string): string => {
  const have = sessionStorage.getItem(key);
  if (have) return have;
  const v = make();
  sessionStorage.setItem(key, v);
  return v;
};

/**
 * A real tab in the class (T-CLASS: "any /student tab joins as one more student"). It works through the
 * worksheet's questions with the normal student flow and tells the teacher tab what it is doing (T-SYNC).
 * The silent check (S-WORK) is what places an unfixed slip on the teacher's screen; the student sees nothing.
 */
// @spec T-SYNC
export function ClassStudent({ classId, problems, name: asked }: { classId: string; problems: string[]; name?: string }) {
  const [me, setMe] = useState<{ id: string; name: string } | null>(null);
  const [q, setQ] = useState(0);
  const [qSince, setQSince] = useState(() => Date.now());
  const [report, setReport] = useState<FlowReport | null>(null);
  const [help, setHelp] = useState<(Help & { slipAt: number | null }) | null>(null);
  const [helpAt, setHelpAt] = useState<number | undefined>(undefined);
  const [slips, setSlips] = useState<Slip[]>([]);
  /** Attempts on questions already finished: the teacher keeps seeing them (S-ATTEMPTS). */
  const [doneAttempts, setDoneAttempts] = useState<AttemptView[]>([]);
  const [pastHelp, setPastHelp] = useState<{ q: number; log: string[] }[]>([]);
  const chan = useRef<ReturnType<typeof openClass> | null>(null);

  useEffect(() => {
    // A fresh id per page load: a duplicated tab copies sessionStorage and would share one row on the board.
    const id = `tab-${Math.random().toString(36).slice(2, 8)}`;
    const name = asked || once("mf:class-name", () => `Guest ${Math.floor(10 + Math.random() * 90)}`);
    setMe({ id, name });
  }, [asked]);

  const problem = problems[Math.min(q, problems.length - 1)]!;
  const lines = useMemo(() => report?.lines ?? [], [report]);

  // Track slips from the silent check (S-WORK): open one when a mistake appears, close it when it's gone.
  // The label comes from the classifier once the student has submitted.
  useEffect(() => {
    const letter = letterOf(problem);
    const toX = (t: string) => swapLetter(t, letter);
    const m = q < problems.length && lines.length ? markWorking(toX(problem), lines.map(toX), letter) : null;
    const bad = m?.kind === "marked" ? m.firstCrossed : null; // a wrong-opposite row is a slip too (G-ONE)
    const now = Date.now();
    setSlips((prev) => {
      let next = prev;
      let open: Slip | null = null;
      if (bad !== null) {
        const wrong = lines[bad - 1]!;
        const attempt = [...(report?.attempts ?? [])].reverse().find((a) => a.firstMistake === bad && a.lines[bad - 1] === wrong.trim());
        const label = typeof attempt?.label === "string" ? attempt.label : null;
        const same = prev.find((s) => s.q === q && s.line === bad && s.wrong === wrong && s.fixedAt === null);
        const submitted = !!attempt || !!same?.submitted;
        open = same
          ? { ...same, label: label ?? same.label, source: label ?? same.label ? "live" : "none", submitted }
          : { q, line: bad, prev: previousEquation(problem, lines, bad), ref: expectedBefore(problem, lines, bad) ?? undefined, wrong, label, source: label ? "live" : "none", at: now, fixedAt: null, submitted };
        if (same && same.submitted === submitted && same.label === open.label) open = same;
        next = same ? prev.map((s) => (s === same ? open! : s)) : [...prev, open];
      }
      next = next.map((s) => (s.fixedAt === null && s !== open ? { ...s, fixedAt: now } : s));
      // A slip the student caught before submitting says nothing about a misconception: it leaves the board.
      // One that was submitted (marked) stays, named or not.
      next = next.filter((s) => s.fixedAt === null || s.label !== null || s.submitted);
      return next.length === prev.length && next.every((s, i) => s === prev[i]) ? prev : next;
    });
  }, [q, problem, problems.length, lines, report]);

  const open = slips.find((s) => s.fixedAt === null && s.q === q) ?? null;

  // Submit opens the tutor by itself (S-GUIDED): the teacher sees that, and its log, without having to press Help.
  const tutorOpen = !!report?.tutorOpen;
  useEffect(() => {
    if (!tutorOpen || !open) return;
    setHelp((h) => (h && h.slipAt === open.at && h.step !== "fixed" ? h : { at: Date.now(), step: "find", log: ["Opened the tutor after Submit"], slipAt: open.at }));
  }, [tutorOpen, open]);

  // Help belongs to one slip: once that slip is gone it reads as fixed, and a new slip starts clean.
  useEffect(() => {
    setHelp((h) => {
      if (!h || h.step === "fixed") return h;
      if (!open || open.at !== h.slipAt) return { ...h, step: "fixed", log: [...h.log, "Fixed the line, carrying on"] };
      return h;
    });
  }, [open]);

  const attempts = useMemo(
    () => [...doneAttempts, ...(report?.attempts ?? []).map((a) => ({ q, n: a.n, lines: a.lines, firstMistake: a.firstMistake, solved: a.solved }))],
    [doneAttempts, report, q],
  );
  // A new tutor session replaces `help`; the one before it moves to the history the panel shows.
  const helpWas = useRef<{ at: number; q: number; log: string[] } | null>(null);
  useEffect(() => {
    const was = helpWas.current;
    if (was && (!help || help.at !== was.at)) setPastHelp((ps) => [...ps, { q: was.q, log: was.log }]);
    helpWas.current = help ? { at: help.at, q, log: help.log } : null;
  }, [help, q]);
  const view: StudentView | null = useMemo(() => {
    if (!me) return null;
    const shownHelp = help && (help.step === "fixed" || (open && open.at === help.slipAt)) ? { at: help.at, step: help.step, log: help.log } : null;
    return { id: me.id, name: me.name, kind: "tab", q, qSince, lines, open, slips, help: shownHelp, attempts, pastHelp, inTutor: tutorOpen };
  }, [me, q, qSince, lines, open, slips, help, attempts, pastHelp, tutorOpen]);

  const latest = useRef(view);
  latest.current = view;
  useEffect(() => {
    if (!me) return;
    const c = openClass(classId, (m: ClassMsg) => {
      if (m.kind === "hello" && latest.current) c.send({ kind: "state", student: latest.current });
      if (m.kind === "help" && m.to === me.id) {
        const slipAt = latest.current?.open?.at ?? null;
        // A second Help for the same slip keeps the log the teacher is already watching.
        setHelp((h) => (h && h.slipAt === slipAt && h.step !== "fixed" ? h : { at: m.at, step: "sent", log: ["Opened the tutor"], slipAt }));
        setHelpAt(m.at);
      }
    });
    chan.current = c;
    const beat = setInterval(() => latest.current && c.send({ kind: "state", student: latest.current }), 10_000);
    const bye = () => c.send({ kind: "bye", id: me.id });
    window.addEventListener("pagehide", bye);
    return () => {
      clearInterval(beat);
      window.removeEventListener("pagehide", bye);
      bye();
      c.close();
    };
  }, [classId, me]);
  useEffect(() => {
    if (view) chan.current?.send({ kind: "state", student: view });
  }, [view]);

  const onReport = useCallback((r: FlowReport) => setReport(r), []);
  const onTutorEvent = useCallback((say: string) => {
    setHelp((h) => {
      if (!h) return h;
      if (h.step === "fixed") return h;
      const step = say.startsWith("Fixed") || say === "Already fixed it" ? "fixed" : say === "Found the wrong term" || h.step === "fix" ? "fix" : "find";
      return { ...h, step, log: [...h.log, say] };
    });
  }, []);

  if (!me) return null;
  if (q >= problems.length)
    return (
      <main className="class-done">
        <p className="lab">[ WORKSHEET DONE ]</p>
        <p>All {problems.length} questions solved. Nice work, {me.name}.</p>
      </main>
    );
  return (
    <StudentFlow
      key={q}
      problem={problem}
      seed={q}
      title={`[ QUESTION ${q + 1} OF ${problems.length} ]`}
      helpAt={helpAt}
      onReport={onReport}
      onTutorEvent={onTutorEvent}
      next={{
        label: q + 1 < problems.length ? "Next question" : "Finish",
        onClick: () => {
          setDoneAttempts((d) => [...d, ...(report?.attempts ?? []).map((a) => ({ q, n: a.n, lines: a.lines, firstMistake: a.firstMistake, solved: a.solved }))]);
          setQ(q + 1);
          setQSince(Date.now());
          setReport(null);
          setHelp(null);
          setHelpAt(undefined);
          setSlips((ss) => ss.map((x) => (x.fixedAt === null ? { ...x, fixedAt: Date.now() } : x)));
        },
      }}
    />
  );
}
