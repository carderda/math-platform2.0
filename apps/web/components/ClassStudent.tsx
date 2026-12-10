"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type ClassMsg, openClass } from "../lib/class-channel";
import type { Help, Slip, StudentView } from "../lib/classroom";
import { markWorking } from "../lib/marks";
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
  const [help, setHelp] = useState<Help | null>(null);
  const [helpAt, setHelpAt] = useState<number | undefined>(undefined);
  const slips = useRef<Slip[]>([]);
  const chan = useRef<ReturnType<typeof openClass> | null>(null);

  useEffect(() => {
    const id = once("mf:class-id", () => `tab-${Math.random().toString(36).slice(2, 8)}`);
    const name = asked || once("mf:class-name", () => `Guest ${Math.floor(10 + Math.random() * 90)}`);
    setMe({ id, name });
  }, [asked]);

  const problem = problems[Math.min(q, problems.length - 1)]!;
  const lines = report?.lines ?? [];

  // The open slip from the silent check; its label from the classifier once the student has submitted.
  const view: StudentView | null = useMemo(() => {
    if (!me) return null;
    const now = Date.now();
    const m = q < problems.length && lines.length ? markWorking(problem, lines) : null;
    const bad = m?.kind === "marked" ? m.firstMistake : null;
    let open: Slip | null = null;
    if (bad !== null) {
      const prev = bad > 1 ? lines[bad - 2]! : problem;
      const wrong = lines[bad - 1]!;
      const attempt = [...(report?.attempts ?? [])].reverse().find((a) => a.firstMistake === bad && a.lines[bad - 1] === wrong.trim());
      const label = typeof attempt?.label === "string" ? attempt.label : null;
      const same = slips.current.find((s) => s.q === q && s.line === bad && s.wrong === wrong && s.fixedAt === null);
      open = same ?? { q, line: bad, prev, wrong, label, source: label ? "live" : "none", at: now, fixedAt: null };
      open.label = label ?? open.label;
      open.source = open.label ? "live" : "none";
      if (!same) slips.current = [...slips.current, open];
    }
    for (const s of slips.current) if (s.fixedAt === null && s !== open) s.fixedAt = now;
    return {
      id: me.id,
      name: me.name,
      kind: "tab",
      q,
      qSince,
      lines,
      open,
      slips: slips.current.map((s) => ({ ...s })),
      help,
      attempts: report?.attempts.length ?? 0,
    };
  }, [me, q, qSince, problem, problems.length, lines, report, help]);

  const latest = useRef(view);
  latest.current = view;
  useEffect(() => {
    if (!me) return;
    const c = openClass(classId, (m: ClassMsg) => {
      if (m.kind === "hello" && latest.current) c.send({ kind: "state", student: latest.current });
      if (m.kind === "help" && m.to === me.id) {
        setHelp({ at: m.at, step: "sent", log: ["Opened the tutor"] });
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
      const step = say.startsWith("Fixed") ? "fixed" : say === "Found the wrong term" || h.step === "fix" ? "fix" : "find";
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
          setQ(q + 1);
          setQSince(Date.now());
          setReport(null);
          setHelp(null);
          setHelpAt(undefined);
        },
      }}
    />
  );
}
