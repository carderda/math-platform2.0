"use client";

import { letterOf, nameLetter, swapLetter, wrongTerm } from "@mf/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import { type ClassMsg, openClass } from "../lib/class-channel";
import {
  STUCK_MS,
  type Slip,
  type StudentView,
  counts,
  lineLetter,
  mistakeGroups,
  needsYou,
  questionRows,
} from "../lib/classroom";
import { makeRoster, makeWorksheet, simAt } from "../lib/sim-class";
import { teacherWording } from "../lib/teacher-wording";
import { LetterProvider } from "./Letter";
import { MathLine } from "./MathPiece";

/** The simulated lesson starts this far in, so the board opens mid-lesson. */
const LESSON_OFFSET_MS = 150_000;
/** A tab that hasn't spoken for this long has left. */
const TAB_GONE_MS = 180_000; // long: a hidden tab's heartbeat is throttled; "bye" removes a tab that closes

const mins = (ms: number): string => (ms < 60_000 ? "under 1 min" : `${Math.floor(ms / 60_000)} min`);
const qName = (q: number) => `Q${q + 1}`;
/** Already in the tutor on their open slip, sent by the teacher or by their own Submit: Help would add nothing. */
const helping = (s: StudentView): boolean => !!(s.open && s.help && s.help.step !== "fixed");
const listNames = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** A line of a question, as the student wrote it, in that question's letter. `hl` marks a piece of it. */
// @spec V-SCREENS
function QLine({ problem, text, hl }: { problem: string; text: string; hl?: { start: number; end: number } | null }) {
  const letter = lineLetter(problem, text);
  return (
    <LetterProvider letter={letter}>
      <MathLine text={swapLetter(text, letter)} hl={hl} />
    </LetterProvider>
  );
}

/** Previous line (green) over the wrong line with its wrong term in red: never a wrong line on its own. */
function SlipLines({ slip, problem }: { slip: Slip; problem: string }) {
  const letter = lineLetter(problem, /[a-z]/i.test(slip.prev) ? slip.prev : slip.wrong); // "6 = 6" has no letter to go by
  const toX = (t: string) => swapLetter(t, letter);
  const hl = (slip.ref ? wrongTerm(toX(slip.ref), toX(slip.wrong)) : null)?.term ?? wrongTerm(toX(slip.prev), toX(slip.wrong))?.term ?? null;
  return (
    <div className="slip-lines">
      <span className="ln g">
        <QLine problem={problem} text={slip.prev} />
      </span>
      <span className="ln w">
        <QLine problem={problem} text={slip.wrong} hl={hl} />
      </span>
    </div>
  );
}

/** Times in a simulated view are lesson time; the board works in wall-clock time. */
function shift(v: StudentView, by: number): StudentView {
  const s = (x: Slip): Slip => ({ ...x, at: x.at + by, fixedAt: x.fixedAt === null ? null : x.fixedAt + by });
  const slips = v.slips.map(s);
  const open = v.open ? slips[v.slips.indexOf(v.open)] ?? s(v.open) : null;
  return { ...v, qSince: v.qSince + by, slips, open, help: v.help ? { ...v.help, at: v.help.at + by } : null };
}

/**
 * The teacher's screen, layout 2 "progress bars" (Carson, 10 Dec 2026): where everyone is per question (T-STUCK),
 * "Go and see" (T-ATTN), what the class is getting wrong across the worksheet (T-MISTAKES), a student panel (T-PANEL),
 * and Help, which sends the tutor (T-PUSH). The class is the simulated students plus any /student?class= tabs (T-SYNC).
 */
// @spec T-PANEL
export function TeacherBoard({ classId, letter = "x" }: { classId: string; letter?: string }) {
  const ws = useMemo(() => makeWorksheet(undefined, letter), [letter]);
  const roster = useMemo(() => makeRoster(ws), [ws]);
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(t0);
  const [helps, setHelps] = useState<Record<string, number[]>>({});
  const [tabs, setTabs] = useState<Record<string, { v: StudentView; seen: number }>>({});
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [panel, setPanel] = useState<string | null>(null);
  const chan = useRef<ReturnType<typeof openClass> | null>(null);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  useEffect(() => {
    const c = openClass(classId, (m: ClassMsg) => {
      if (m.kind === "state") setTabs((ts) => ({ ...ts, [m.student.id]: { v: m.student, seen: Date.now() } }));
      if (m.kind === "bye")
        setTabs((ts) => {
          const { [m.id]: _gone, ...rest } = ts;
          return rest;
        });
    });
    chan.current = c;
    c.send({ kind: "hello" });
    return () => c.close();
  }, [classId]);

  const lessonNow = now - t0 + LESSON_OFFSET_MS;
  const toWall = t0 - LESSON_OFFSET_MS;
  const students: StudentView[] = useMemo(() => {
    const sims = roster.map((p) => shift(simAt(p, ws, lessonNow, helps[p.id] ?? []), toWall));
    const live = Object.values(tabs)
      .filter((x) => now - x.seen < TAB_GONE_MS)
      .map((x) => x.v);
    return [...live, ...sims];
  }, [roster, ws, lessonNow, helps, toWall, tabs, now]);

  const help = (ids: string[]) => {
    const at = Date.now();
    const lessonAt = at - toWall;
    setHelps((h) => {
      const out = { ...h };
      for (const id of ids) if (id.startsWith("sim-")) out[id] = [...(out[id] ?? []), lessonAt];
      return out;
    });
    for (const id of ids) if (!id.startsWith("sim-")) chan.current?.send({ kind: "help", to: id, at });
  };

  const c = counts(ws.problems, students);
  const rows = questionRows(ws.problems, students, now);
  const attn = needsYou(students);
  const groups = mistakeGroups(students);
  const byId = (id: string) => students.find((s) => s.id === id);
  const sel = panel ? byId(panel) : undefined;

  const helpButton = (s: StudentView, ghost = false) =>
    helping(s) ? (
      <span className="t-helping">In the tutor · {s.help!.log[s.help!.log.length - 1]}</span>
    ) : (
      <button className={`t-btn${ghost ? " ghost" : ""}`} onClick={() => help([s.id])}>
        Help
      </button>
    );

  return (
    <main className="teacher">
      <header className="t-head">
        <h1>
          {classId} · {ws.title}
        </h1>
        <div className="t-chips">
          <span>{c.working} working</span>
          <span>{c.finished} finished</span>
          <span className={c.needYou ? "hot" : ""}>{c.needYou} need you</span>
        </div>
      </header>

      <section className="t-box t-rail" aria-label="Where everyone is">
        {rows.map((r) => {
          const fin = Math.round(r.finished * 100);
          const slip = Math.round(r.slipping * 100);
          return (
            <div key={r.q} className="t-qrow">
              <button className="t-qhead" onClick={() => setOpenRow(openRow === r.q ? null : r.q)} aria-expanded={openRow === r.q}>
                <b>{qName(r.q)}</b> <QLine problem={r.problem} text={r.problem} />
              </button>
              <div className="t-bar" role="img" aria-label={`${fin}% finished, ${slip}% with a mistake on it`}>
                <i className="fin" style={{ width: `${fin}%` }} />
                <i className="slip" style={{ width: `${slip}%` }} />
              </div>
              <span className="t-sub">
                {r.on.length} working on it
                {r.stuck.length ? (
                  <>
                    {" · "}
                    <b className="t-hot">stuck: {listNames(r.stuck.map((s) => `${s.name} ${mins(now - s.open!.at)}`))}</b>
                  </>
                ) : null}
                {(() => {
                  const fresh = r.slipped.filter((s) => !r.stuck.includes(s));
                  return fresh.length ? ` · ${listNames(fresh.map((s) => s.name))} ${fresh.length === 1 ? "has" : "have"} a mistake` : null;
                })()}
              </span>
              {openRow === r.q ? (
                <div className="t-names">
                  {r.on.length ? (
                    r.on.map((s) => (
                      <button key={s.id} className={`t-name${s.open ? " hot" : ""}`} onClick={() => setPanel(s.id)}>
                        {s.name}
                        {s.kind === "tab" ? " (tab)" : ""}
                      </button>
                    ))
                  ) : (
                    <span className="t-sub">Nobody on it right now.</span>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
        <p className="t-legend">
          bar: <b className="fin">■</b> finished this question · <b className="slip">■</b> has a mistake on it · □ not there yet · click a question for names
        </p>
      </section>

      <section className="t-box t-attn" aria-label="Go and see">
        <div className="t-sec">
          <h2>Go and see</h2>
          <p className="t-sub">Each card is one student. Help sends them the tutor.</p>
        </div>
        <div className="t-scroll">
          {attn.length === 0 ? <p className="t-sub t-empty">Nobody needs you right now.</p> : null}
          {attn.map((s) => {
            const stuck = now - s.open!.at >= STUCK_MS;
            return (
              <article key={s.id} className={`t-card${stuck ? " stuck" : ""}`}>
                <div className="t-cardtop">
                  <button className="t-who" onClick={() => setPanel(s.id)}>
                    <b>{s.name}</b> <span className="t-sub">{qName(s.open!.q)} · {mins(now - s.open!.at)}</span>
                  </button>
                  {helpButton(s, !stuck)}
                </div>
                {s.open!.label === "no-match" ? <p className="t-sub t-nomatch">Didn’t match a known mistake: worth a look.</p> : null}
                <SlipLines slip={s.open!} problem={ws.problems[s.open!.q]!} />
              </article>
            );
          })}
        </div>
      </section>

      <section className="t-box t-mist" aria-label="What the class is getting wrong">
        <div className="t-sec">
          <h2>What the class is getting wrong</h2>
          <p className="t-sub">Biggest first. Teach it once to the group.</p>
        </div>
        <div className="t-scroll">
          {groups.length === 0 ? <p className="t-sub t-empty">No mistakes yet.</p> : null}
          {groups.map((g) => {
            const w = teacherWording(g.label);
            // Unnamed slips aren't known to be the same mistake, so they never count as a repeat.
            const twice = g.label === null ? [] : g.students.filter((s) => (g.repeats[s.id] ?? 0) >= 2).map((s) => `${s.name} ${g.repeats[s.id] === 2 ? "twice" : `${g.repeats[s.id]} times`}`);
            return (
              <article key={g.label ?? "none"} className="t-mrow">
                <div className="t-mname">
                  <div className="t-big">{g.students.length}</div>
                  <b>{w.name}</b>
                  <div className="t-sub">
                    {listNames(g.questions.map(qName))}
                    {twice.length ? ` · ${twice.join(", ")}` : ""}
                  </div>
                </div>
                <div className="t-mex">
                  <SlipLines slip={g.example} problem={ws.problems[g.example.q]!} />
                </div>
                <div className="t-mact">
                  {(() => {
                    const toHelp = g.open.filter((s) => !helping(s));
                    if (!g.open.length) return <span className="t-sub">All fixed ✓</span>;
                    if (!toHelp.length) return <span className="t-helping">{g.open.length === 1 ? "In the tutor" : `All ${g.open.length} in the tutor`}</span>;
                    return (
                      <button className="t-btn" onClick={() => help(toHelp.map((s) => s.id))}>
                        {toHelp.length === 1
                          ? `Help ${toHelp[0]!.name}`
                          : toHelp.length < g.students.length
                            ? `Help the ${toHelp.length} still on it`
                            : toHelp.length === 2
                              ? "Help both"
                              : `Help all ${toHelp.length}`}
                      </button>
                    );
                  })()}
                  <span className="t-sub">
                    {g.students.map((s, i) => {
                      const on = g.open.includes(s);
                      return (
                        <span key={s.id}>
                          {i ? ", " : ""}
                          <button className={`t-link${on ? " hot" : ""}`} onClick={() => setPanel(s.id)} title={on ? "still on it" : "fixed"}>
                            {s.name}
                            {on ? "" : " ✓"}
                          </button>
                        </span>
                      );
                    })}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {sel ? <StudentPanel s={sel} problems={ws.problems} now={now} onClose={() => setPanel(null)} onHelp={() => help([sel.id])} /> : null}
    </main>
  );
}

/** S3: the student's work up to the first mistake, the diagnosis, and Help, with the tutor's progress live. */
// @spec T-PANEL
function StudentPanel({ s, problems, now, onClose, onHelp }: { s: StudentView; problems: string[]; now: number; onClose: () => void; onHelp: () => void }) {
  const done = s.q >= problems.length;
  const w = teacherWording(s.open?.label);
  // Every slip but the open one, newest first, each with the line before it (T-PANEL).
  const earlier = s.slips.filter((x) => x !== s.open && x.fixedAt !== null).sort((a, b) => b.at - a.at);
  // The latest attempt is the work shown above while it's unchanged; every other one is history.
  const last = s.attempts?.filter((a) => a.q === s.q).at(-1);
  const pastAttempts = (s.attempts ?? []).filter((a) => a !== last || a.lines.join("\n") !== s.lines.map((l) => l.trim()).join("\n")).reverse();
  const upTo = s.open ? s.lines.slice(0, s.open.line - 1) : s.lines;
  return (
    <aside className="t-panel" aria-label={`${s.name}'s work`}>
      <div className="t-panelhead">
        <h2>
          {s.name}
          {s.kind === "tab" ? <span className="t-sub"> · live tab</span> : null}
        </h2>
        <button className="t-btn ghost" onClick={onClose} aria-label="Close">
          Close
        </button>
      </div>
      <p className="t-sub">
        {done ? "Finished the worksheet" : `${qName(s.q)} · on it ${mins(now - s.qSince)}`}
        {(() => {
          const here = (s.attempts ?? []).filter((a) => a.q === s.q).length;
          return here ? ` · ${here} ${here === 1 ? "attempt" : "attempts"} submitted` : "";
        })()}
      </p>
      {!done ? (
        <div className="t-work">
          {s.open?.line === 1 ? null : (
            <span className="ln p">
              <QLine problem={problems[s.q]!} text={problems[s.q]!} />
            </span>
          )}
          {(s.open ? upTo.slice(0, -1) : upTo).map((l, i) => (
            <span key={i} className="ln">
              <QLine problem={problems[s.q]!} text={l} />
            </span>
          ))}
          {s.open ? <SlipLines slip={s.open} problem={problems[s.open.q]!} /> : null}
          {!s.lines.length ? <span className="t-sub">No lines yet.</span> : null}
        </div>
      ) : null}
      {s.open ? (
        <>
          <h3>What went wrong</h3>
          <p>
            <b>{w.name}.</b> {nameLetter(w.did, letterOf(problems[s.open.q]!))}
          </p>
          <p className="t-sub">Stuck on this line {mins(now - s.open.at)}.</p>
          {helping(s) ? null : (
            <button className="t-btn" onClick={onHelp}>
              Help {s.name}
            </button>
          )}
        </>
      ) : null}
      {earlier.length ? (
        <>
          <h3>Earlier mistakes</h3>
          {earlier.map((x) => (
            <div key={`${x.q}-${x.at}`} className="t-earlier">
              <p className="t-sub">
                {qName(x.q)} · {teacherWording(x.label).name.toLowerCase()} · fixed
              </p>
              <SlipLines slip={x} problem={problems[x.q]!} />
            </div>
          ))}
        </>
      ) : !s.open ? (
        <p className="t-sub">No mistakes so far.</p>
      ) : null}
      {pastAttempts.length ? (
        <>
          <h3>Earlier attempts</h3>
          {pastAttempts.map((a) => (
            <div key={`${a.q}-${a.n}`} className="t-work t-attempt">
              <p className="t-sub">
                {qName(a.q)} · attempt {a.n}{a.solved ? " · solved ✓" : ""}
              </p>
              {a.lines.map((l, i) => (
                <span key={i} className={`ln${a.firstMistake === i + 1 ? " w" : a.firstMistake !== null && i + 1 > a.firstMistake ? " after" : ""}`}>
                  <QLine problem={problems[a.q]!} text={l} />
                </span>
              ))}
            </div>
          ))}
        </>
      ) : null}
      {s.pastHelp?.length ? (
        <>
          <h3>Earlier in the tutor</h3>
          {s.pastHelp.map((h, k) => (
            <div key={k} className="t-earlier">
              <p className="t-sub">{qName(h.q)}</p>
              <ol className="t-log">
                {h.log.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ol>
            </div>
          ))}
        </>
      ) : null}
      {s.help ? (
        <>
          <h3>In the tutor</h3>
          <ol className="t-log">
            {s.help.log.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ol>
        </>
      ) : null}
    </aside>
  );
}
