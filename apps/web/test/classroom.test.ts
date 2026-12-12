import { checkSolution } from "@mf/engine";
import { describe, expect, it } from "vitest";
import { STUCK_MS, type Slip, type StudentView, counts, mistakeGroups, needsYou, questionRows } from "../lib/classroom";
import { HELP_MS, makeRoster, makeWorksheet, simAt } from "../lib/sim-class";

const ws = makeWorksheet();
const roster = makeRoster(ws);

describe("[T-CLASS] simulated class", () => {
  it("[T-CLASS] one worksheet of 3 generator problems, each solved by its correct run", () => {
    expect(ws.problems).toHaveLength(3);
    expect(makeWorksheet().problems).toEqual(ws.problems); // reproducible
    ws.problems.forEach((p, q) => expect(checkSolution(p, ws.correct[q]!).correct).toBe(true));
  });

  it("[T-CLASS] 24 students, at most one misconception each, several groups and some repeats", () => {
    expect(roster).toHaveLength(24);
    const labels = roster.map((p) => new Set(p.plans.map((pl) => pl.label).filter(Boolean)));
    expect(labels.every((s) => s.size <= 1)).toBe(true);
    expect(new Set(labels.flatMap((s) => [...s])).size).toBeGreaterThanOrEqual(3);
    expect(roster.some((p) => p.plans.filter((pl) => pl.bugLine !== null).length >= 2)).toBe(true);
    expect(roster.some((p) => p.plans.every((pl) => pl.bugLine === null))).toBe(true);
  });

  it("[T-CLASS] every slip the checker sees is the injected line, with the line before it", () => {
    for (const p of roster)
      p.plans.forEach((pl, q) => {
        if (pl.bugLine === null) return;
        expect(checkSolution(ws.problems[q]!, pl.lines).firstWrongLine).toBe(pl.bugLine);
      });
    const stuck = roster.find((p) => p.selfFix === null && p.plans.some((pl) => pl.bugLine !== null))!;
    const v = simAt(stuck, ws, 60 * 60_000);
    expect(v.open).not.toBeNull();
    const q = v.open!.q;
    expect(v.open!.prev).toBe(v.open!.line === 1 ? ws.problems[q] : v.lines[v.open!.line - 2]);
    expect(v.lines[v.lines.length - 1]).toBe(v.open!.wrong);
  });

  it("[T-CLASS] a stuck student stays stuck until Help, then fixes it and finishes the worksheet", () => {
    const p = roster.find((r) => r.selfFix === null && r.plans.some((pl) => pl.bugLine !== null))!;
    const helps: number[] = [];
    let t = 0;
    for (let guard = 0; guard < 20; guard++) {
      t += 5 * 60_000;
      const v = simAt(p, ws, t, helps);
      if (v.q === 3) break;
      if (v.open) {
        expect(simAt(p, ws, t + 30 * 60_000, helps).open).not.toBeNull(); // never fixes itself
        helps.push(t);
        const mid = simAt(p, ws, t + 5_000, helps);
        expect(mid.help?.log[0]).toBe("Opened the tutor");
        expect(mid.open).not.toBeNull();
        const after = simAt(p, ws, t + HELP_MS, helps);
        expect(after.open).toBeNull();
        expect(after.slips.find((s) => s.q === v.open!.q)!.fixedAt).toBe(t + HELP_MS);
      }
    }
    const end = simAt(p, ws, t + 60 * 60_000, helps);
    expect(end.q).toBe(3);
    expect(end.slips.every((s) => s.fixedAt !== null)).toBe(true);
  });

  it("[T-CLASS] after a fix they carry on from the right line", () => {
    const p = roster.find((r) => r.selfFix !== null && r.plans.some((pl) => pl.bugLine !== null))!;
    const q = p.plans.findIndex((pl) => pl.bugLine !== null);
    let t = 0;
    let v = simAt(p, ws, t);
    while (!(v.q === q && v.open)) v = simAt(p, ws, (t += 1000));
    const fixAt = v.open!.at + p.selfFix!;
    const after = simAt(p, ws, fixAt + 1);
    if (after.q === q) expect(checkSolution(ws.problems[q]!, after.lines).firstWrongLine).toBeNull();
  });
});

const slip = (q: number, label: string | null, at: number, open = true): Slip => ({
  q, line: 1, prev: "4x + 7 = 2x + 19", wrong: "4x - 2x = 19 + 7", label, source: "injected", at, fixedAt: open ? null : at + 1,
});
const student = (id: string, q: number, slips: Slip[], openIdx: number | null): StudentView => ({
  id, name: id, kind: "sim", q, qSince: 0, lines: [], open: openIdx === null ? null : slips[openIdx]!, slips, help: null,
});

describe("[T-STUCK] [T-ATTN] [T-MISTAKES] teacher summaries", () => {
  const a = slip(0, "transpose-sign", 1000, false);
  const b = slip(2, "transpose-sign", 5000);
  const s = [
    student("dev", 2, [a, b], 1),
    student("ava", 0, [slip(0, "transpose-sign", 2000)], 0),
    student("grace", 1, [slip(1, "distribute-first", 500)], 0),
    student("ned", 3, [], null),
    student("mo", 1, [], null),
  ];
  const now = 2000 + STUCK_MS;

  it("[T-STUCK] one row per question: bar shares, who is on it, who is stuck", () => {
    const rows = questionRows(ws.problems, s, now);
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.on.length)).toEqual([1, 2, 1]);
    expect(rows[0]!.finished).toBeCloseTo(4 / 5); // dev, grace, mo, ned are past Q1
    expect(rows[2]!.stuck.map((x) => x.id)).toEqual([]); // dev slipped at 5000, not stuck yet
    expect(rows[1]!.stuck.map((x) => x.id)).toEqual(["grace"]);
  });

  it("[T-ATTN] needs you: open slips only, longest first", () => {
    expect(needsYou(s).map((x) => x.id)).toEqual(["grace", "ava", "dev"]);
    // [T-NOMATCH] a slip the tool couldn't explain goes to the top
    const odd = s.map((v) => (v.id === "dev" && v.open ? { ...v, open: { ...v.open, label: "no-match" } } : v));
    expect(needsYou(odd).map((x) => x.id)).toEqual(["dev", "grace", "ava"]);
    expect(counts(ws.problems, s)).toEqual({ working: 4, finished: 1, needYou: 3 });
  });

  it("[T-MISTAKES] grouped by misconception across questions, biggest first, repeat flag, Help reaches open ones", () => {
    const g = mistakeGroups(s);
    expect(g.map((x) => x.label)).toEqual(["transpose-sign", "distribute-first"]);
    expect(g[0]!.students.map((x) => x.id).sort()).toEqual(["ava", "dev"]);
    expect(g[0]!.questions).toEqual([0, 2]);
    expect(g[0]!.repeats.dev).toBe(2);
    expect(g[0]!.open.map((x) => x.id).sort()).toEqual(["ava", "dev"]);
    expect(g[0]!.example).toBe(b); // latest open slip
  });

  it("[T-MISTAKES] unnamed slips sort last", () => {
    const g = mistakeGroups([...s, student("eli", 0, [slip(0, null, 10)], 0), student("x", 0, [slip(0, null, 11)], 0), student("y", 0, [slip(0, null, 12)], 0)]);
    expect(g[g.length - 1]!.label).toBeNull();
  });
});
