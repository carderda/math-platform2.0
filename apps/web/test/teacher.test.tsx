import { MISCONCEPTION_IDS } from "@mf/engine";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TeacherBoard } from "../components/TeacherBoard";
import { type ClassMsg, openClass } from "../lib/class-channel";
import { HELP_MS, makeRoster, makeWorksheet, simAt } from "../lib/sim-class";
import { TEACHER_WORDING, teacherWording } from "../lib/teacher-wording";

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("[T-PANEL] [T-STUCK] [T-ATTN] [T-MISTAKES] teacher board", () => {
  const html = renderToStaticMarkup(<TeacherBoard classId="8B" />);
  it("[T-STUCK] one row per worksheet question with a bar, no line-level rows", () => {
    expect(html.match(/class="t-qrow"/g)).toHaveLength(3);
    expect(html.match(/class="t-bar"/g)).toHaveLength(3);
    expect(text(html)).not.toMatch(/Line \d/);
  });
  it("[T-ATTN] [T-MISTAKES] every wrong line is shown under the line before it", () => {
    const slips = html.match(/class="slip-lines"/g) ?? [];
    expect(slips.length).toBeGreaterThan(0);
    expect(html.match(/class="ln g"/g)).toHaveLength(slips.length);
    expect(html.match(/class="ln w"/g)).toHaveLength(slips.length);
    expect(html).toContain('class="red-term"');
  });
  it("[T-MISTAKES] groups use plain words, biggest first", () => {
    const sizes = [...html.matchAll(/class="t-big">(\d+)</g)].map((m) => Number(m[1]));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(text(html)).toContain("Moved a term, kept its sign");
  });
  it("[T-PANEL] every misconception has teacher wording; unnamed slips say so", () => {
    for (const id of MISCONCEPTION_IDS) expect(TEACHER_WORDING[id]?.name).toBeTruthy();
    expect(teacherWording(null).name).toBe("Not named yet");
  });
});

describe("[T-SYNC] [T-PUSH] tabs and Help", () => {
  it("[T-SYNC] [T-PUSH] a teacher tab's Help reaches the student tab over the channel", async () => {
    const got: ClassMsg[] = [];
    const student = openClass("test", (m) => got.push(m));
    const teacher = openClass("test", () => {});
    teacher.send({ kind: "help", to: "tab-1", at: 5 });
    await new Promise((r) => setTimeout(r, 50));
    student.close();
    teacher.close();
    expect(got).toEqual([{ kind: "help", to: "tab-1", at: 5 }]);
  });
  it("[T-PUSH] Help to a simulated student plays the tutor, live, and fixes the line", () => {
    const ws = makeWorksheet();
    const p = makeRoster(ws).find((r) => r.selfFix === null && r.plans.some((pl) => pl.bugLine !== null))!;
    let t = 0;
    while (!simAt(p, ws, t).open) t += 1000;
    const log = (dt: number) => simAt(p, ws, t + dt, [t]).help?.log;
    expect(log(1000)).toEqual(["Opened the tutor"]);
    expect(log(8000)).toEqual(["Opened the tutor", "Tapped the wrong term", "Picked the right fix"]);
    expect(simAt(p, ws, t + HELP_MS, [t]).open).toBeNull();
  });
});
