// @vitest-environment happy-dom
/**
 * V-SCREENS: a question in another letter is in that letter everywhere the student and the teacher look, and what the
 * student types in it is read. The whole flow runs on the real components.
 */
import { readFileSync } from "node:fs";
import { loadRecording, replayClassifier } from "@mf/classifier";
import { swapLetter } from "@mf/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudentFlow } from "../components/StudentFlow";
import { TeacherBoard } from "../components/TeacherBoard";
import { classifyWorking } from "../lib/classify-server";
import { whyUnreadable } from "../lib/marks";
import { lineLetter } from "../lib/classroom";
import { inLetter, letterParam, problemForSeed } from "../lib/problems";
import { makeRoster, makeWorksheet, simAt } from "../lib/sim-class";
import { TEACHER_WORDING } from "../lib/teacher-wording";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const sent: { problem: string; lines: string[] }[] = [];
const events: string[] = [];
const reports: string[][] = [];

beforeEach(() => {
  sent.length = events.length = reports.length = 0;
  vi.stubGlobal("fetch", async (_: string, init: { body: string }) => {
    sent.push(JSON.parse(init.body));
    return { json: async () => ({ label: null }) };
  });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", () => ({ matches: true })); // reduced motion: fixes apply at once
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

/** Everything on the page a person or a screen reader gets: text, placeholders, spoken names and typed values. */
const page = (): string => {
  const attrs = [...host.querySelectorAll("*")].flatMap((e) => ["aria-label", "placeholder", "title"].map((a) => e.getAttribute(a) ?? ""));
  return [host.textContent, ...attrs, ...[...host.querySelectorAll("input")].map((i) => i.value)].filter(Boolean).join(" ¦ ");
};
/** An x standing as a variable, e.g. "3x", "all x", "x-term"; not the x in "next" or "example". */
const LONE_X = /(?<![a-z'’])x(?![a-z])/i;
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name)!;
const click = async (name: string) => { const b = button(name); expect(b, `button "${name}" in ${page()}`).toBeTruthy(); await act(async () => b.click()); };
const type = (value: string) =>
  act(() => {
    const input = host.querySelector("input")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const start = async (problem: string) => {
  act(() => root.render(<StudentFlow problem={problem} seed={1} onReport={(r) => reports.push(r.lines)} onTutorEvent={(s) => events.push(s)} />));
  expect(page()).not.toMatch(LONE_X);
  await click("Start");
};
const write = async (...lines: string[]) => {
  for (const [i, l] of lines.entries()) {
    type(l);
    expect(host.querySelector("input")!.value).toBe(l);
    await click(i === lines.length - 1 ? "Submit" : "Add line");
  }
};

describe("[V-SCREENS] the student's screen is in the question's letter", () => {
  it.each(["y", "n", "a", "t"])("[V-SCREENS] a right working in %s is SOLVED, with no x on any screen", async (L) => {
    await start(swapLetter("3x + 2 = 11", L));
    await write("-2 -2", `3${L} = 9`, "÷3 ÷3", `${L} = 3`);
    expect(page()).toContain("[ SOLVED ]");
    expect(page()).not.toMatch(LONE_X);
    expect(reports.at(-1)).toEqual(["-2 -2", `3${L} = 9`, "÷3 ÷3", `${L} = 3`]); // the teacher gets what was typed
  });

  it.each(["y", "a"])("[V-SCREENS] the tutor's tiles, hints and answer box are in %s", async (L) => {
    await start(swapLetter("12x - 20 = 4x - 44", L));
    await write(`12${L} + 4${L} = -44 + 20`, `${L} = -1.5`);
    expect(sent).toEqual([{ problem: swapLetter("12x - 20 = 4x - 44", L), lines: [`12${L} + 4${L} = -44 + 20`, `${L} = -1.5`] }]);
    expect(page()).not.toMatch(LONE_X);
    await click(`term 12${L}`);
    expect(page()).not.toMatch(LONE_X);
    await click(`plus sign before 4${L}`);
    expect(page()).toContain(`What should +4${L} be?`);
    type(`4${L}`);
    expect(host.querySelector<HTMLInputElement>(".tut-input")!.value).toBe(`4${L}`);
    await click("Check");
    expect(events).toContain(`Typed a wrong fix: 4${L}`);
    expect(page()).not.toMatch(LONE_X);
    type(`-4${L}`);
    await click("Check");
    expect(reports.at(-1)).toEqual([`12${L} - 4${L} = -44 + 20`]);
  });

  it("[V-SCREENS] a wrong-opposite row asks about the question's letter", async () => {
    await start("3y = 24");
    await write("-3 -3", "y = 21");
    expect(page()).toContain("3y means 3×y");
    expect(page()).not.toMatch(LONE_X);
    type("÷3");
    await click("Check");
    expect(reports.at(-1)).toEqual(["÷3 ÷3", "y = 8"]);
  });

  it("[V-SCREENS] all y is an answer, and the true-or-false talk is about y", async () => {
    await start("2y + 6 = 2(y + 3)");
    await write("2y + 6 = 2y + 6", "-2y -2y", "6 = 6", "y = 0");
    expect(page()).toContain("no y left in it");
    type("true");
    await click("Check");
    expect(page()).toContain("which values of y");
    expect(page()).not.toMatch(LONE_X);
    type("5");
    await click("Check");
    expect(page()).toContain("Pick any y");
    type("all y");
    await click("Check");
    expect(reports.at(-1)!.at(-1)).toBe("all y");
    await click("Submit");
    expect(page()).toContain("[ SOLVED ]");
  });

  it("[V-SCREENS] a line in the wrong letter says which letter to use, and nothing is marked", async () => {
    await start("3y + 2 = 11");
    await write("3x = 9");
    expect(page()).toContain("This question uses y.");
    expect(host.querySelectorAll('[data-mark="mistake"]')).toHaveLength(0);
    expect(host.querySelector("[data-line='1']")!.textContent).toContain("3x"); // still shown as typed
    expect(sent).toEqual([]);
  });

  it.each([
    ["Fix it", "12y - 20 = 4y - 44", ["12y + 4y = -44 + 20", "y = -1.5"], "plus sign before 4y", "-4x"],
    ["Undo it", "3y = 24", ["-3 -3", "y = 21"], null, "-3x -3x"],
    ["Think it through", "2y + 6 = 2(y + 3)", ["2y + 6 = 2y + 6", "-2y -2y", "6 = 6", "y = 0"], "true", "all x"],
  ] as const)("[V-SCREENS] %s: an answer in the wrong letter is not a wrong answer", async (_, problem, lines, first, typed) => {
    await start(problem);
    await write(...lines);
    if (first === "true") { type("true"); await click("Check"); } else if (first) await click(first);
    const tutorText = () => [...host.querySelectorAll(".tut-hint")].map((e) => e.textContent).join("|");
    type(typed);
    await click("Check");
    expect(tutorText()).toBe("This question uses y.");
    expect(host.querySelector<HTMLInputElement>(".tut-input")!.value).toBe(typed); // kept, to fix
    expect(events.at(-1)).toBe(`Used the wrong letter: ${typed}`);
    type("5");
    await click("Check");
    expect(tutorText()).toContain("Not quite");
    expect(tutorText()).not.toContain("This question uses");
    if (first === "true") {
      type("all x");
      await click("Check");
      type("all y");
      await click("Check");
      expect(tutorText()).not.toContain("This question uses"); // gone once it's right
    }
  });

  it.each(["y", "t", "f", "n", "a"].flatMap((l) => ["T", "t", "y", "yes", "true", "F", "n", "no"].map((typed) => [l, typed] as const)))(
    "[V-SCREENS] true or false in a question about %s: %s is an answer, not a letter",
    async (l, typed) => {
      await start(`2${l} + 6 = 2(${l} + 3)`);
      await write(`2${l} + 6 = 2${l} + 6`, `-2${l} -2${l}`, "6 = 6", `${l} = 0`);
      type(typed);
      await click("Check");
      const hint = [...host.querySelectorAll(".tut-hint")].map((e) => e.textContent).join("|");
      expect(hint).not.toContain("This question uses");
      if (/^(t|y)/i.test(typed)) expect(host.textContent).toContain("[ 2 / 2 ]");
      else expect(hint).toContain("Not quite");
    },
  );

  it("[V-SCREENS] an x that means times in a tutor box isn't called the wrong letter", async () => {
    await start("y/3 + 3 = 0");
    await write("-3 -3", "y/3 = -3", "/3 /3", "y = -1");
    type("x 3");
    await click("Check");
    const hint = [...host.querySelectorAll(".tut-hint")].map((e) => e.textContent).join("|");
    expect(hint).toContain("Not quite");
    expect(hint).not.toContain("This question uses");
  });

  it("[V-SCREENS] the next problem keeps the letter", async () => {
    act(() => root.render(<StudentFlow problem="y + 2 = 5" seed={4} />));
    await click("Start");
    await write("-2 -2", "y = 3");
    expect(host.querySelector('a[href^="/student"]')!.getAttribute("href")).toBe("/student?seed=5&letter=y");
  });
});

describe("[V-SCREENS] why a line can't be read", () => {
  it("[V-SCREENS] in a question about y", () => {
    // Lines reach this already swapped, as the student's screen holds them.
    const why = (typed: string) => whyUnreadable(swapLetter(typed, "y"), "y");
    for (const t of ["2x = 12", "2n = 12", "all x", "x = 4"]) expect(why(t), t).toBe("This question uses y.");
    expect(why("no soluton")).toBe("write no solution or all y");
    expect(why("true")).toBe("true or false is not an answer: which values of y work?");
    expect(why("x2 x2")).toBe("use × or * for times, e.g. ×2 ×2");
    expect(why("2 x 3 = 6")).toBe("use × or * for times, e.g. ×2 ×2");
    expect(why("divide by 4")).toBe("write the move as symbols, e.g. ÷4 ÷4");
    for (const t of ["2 x y = 6", "y x 2 = 6", "2x(y + 3) = 10", "3y x 2"]) expect(why(t), t).toBe("use × or * for times, e.g. ×2 ×2");
    for (const t of ["2x 2x", "-2x 2x", "-4x -4x", "all a", "every a", "a can be any number", "3a = 9", "i = 2"]) expect(why(t), t).toBe("This question uses y.");
    for (const t of ["so y = 3", "y is -3", "i dont know", "y = 3 cm", "y equals -3"]) expect(why(t), t).toBe("write just the equation, without words");
    expect(whyUnreadable(swapLetter("all x", "a"), "a")).toBe("This question uses a.");
    expect(why("y - 6")).toBe("this line needs an = sign");
  });
});

describe("[V-SCREENS] naming the mistake", () => {
  it("[V-SCREENS] every recorded answer replays for the same working in another letter, with no new prompt", async () => {
    const rec = loadRecording("data/eval/recording.json");
    const replay = replayClassifier(rec);
    const items = ["benchmark", "heldout-v1"].flatMap((f) => (JSON.parse(readFileSync(`data/benchmark/${f}.json`, "utf8")) as { items: { id: string; problem: string; steps: string[] }[] }).items);
    let named = 0;
    for (const i of items) {
      const x = await classifyWorking({ problem: i.problem, lines: i.steps }, replay);
      for (const L of ["y", "a"]) expect(await classifyWorking({ problem: swapLetter(i.problem, L), lines: i.steps.map((l) => swapLetter(l, L)) }, replay), `${i.id} in ${L}`).toEqual(x);
      if (x.label) named++;
    }
    expect(named).toBeGreaterThan(40);
  });
  it("[V-SCREENS] a question with two letters is refused before any paid call", async () => {
    const paid = vi.fn();
    expect(await classifyWorking({ problem: "2x + y = 3", lines: ["2x = 3"] }, paid)).toEqual({ label: null, why: "bad-input" });
    expect(paid).not.toHaveBeenCalled();
  });
});

describe("[V-SCREENS] the teacher's screen", () => {
  const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'");
  it("[V-SCREENS] the class board, its example lines and its red terms are in the question's letter", () => {
    const x = renderToStaticMarkup(<TeacherBoard classId="8B" />), y = renderToStaticMarkup(<TeacherBoard classId="8B" letter="y" />);
    expect(text(y)).not.toMatch(LONE_X);
    expect((y.match(/class="red-term"/g) ?? []).length).toBe((x.match(/class="red-term"/g) ?? []).length);
    expect(y.match(/tm-var/g)!.length).toBe(x.match(/tm-var/g)!.length);
  });
  it("[V-SCREENS] the simulated class makes the same mistakes in y", () => {
    const wx = makeWorksheet(), wy = makeWorksheet(2026, "y");
    expect(wy.problems).toEqual(wx.problems.map((p) => swapLetter(p, "y")));
    const at = (w: typeof wx) => makeRoster(w).map((p) => simAt(p, w, 400_000));
    expect(at(wy).map((s) => s.lines)).toEqual(at(wx).map((s) => s.lines.map((l) => swapLetter(l, "y"))));
    expect(at(wy).map((s) => s.slips.map((k) => k.label))).toEqual(at(wx).map((s) => s.slips.map((k) => k.label)));
  });
  it("[V-SCREENS] a student who joined in another letter is shown in theirs", () => {
    expect(lineLetter("4y - 9 = 8y - 5", "4x - 9 = 8x - 5")).toBe("x");
    expect(lineLetter("4y - 9 = 8y - 5", "4y - 9 = 8y - 5")).toBe("y");
    for (const t of ["no solution", "all y", "every y works", "-9 = -5"]) expect(lineLetter("4y - 9 = 8y - 5", t), t).toBe("y");
  });
  it("[V-SCREENS] no mistake is named after x", () => {
    expect(TEACHER_WORDING["combine-unlike"]!.name).toBe("Joined letter and number");
    for (const w of Object.values(TEACHER_WORDING)) expect(w.name).not.toMatch(LONE_X);
  });
});

describe("[V-SCREENS] opening a question in a letter", () => {
  it("[V-SCREENS] letter= takes one letter a-z, and anything else is x", () => {
    expect(["y", "Y", "x", undefined, "", "xy", "3", "é"].map(letterParam)).toEqual(["y", "y", "x", "x", "x", "x", "x", "x"]);
    expect(inLetter("4x + 7 = 2x + 19", "y")).toBe("4y + 7 = 2y + 19");
    expect(inLetter(problemForSeed(4), "x")).toBe(problemForSeed(4));
  });
});
