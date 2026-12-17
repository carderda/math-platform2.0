// @vitest-environment happy-dom
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Pair, makePair, makeRng } from "@mf/engine";
import { SystemFlow } from "../components/SystemFlow";
import { Working } from "../components/Working";
import { canSubmitPair, markPair, whyUnreadablePair } from "../lib/system-marks";
import { TEACHER_WORDING } from "../lib/teacher-wording";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const PAIR: Pair = ["3x + y = 11", "x + y = 5"];
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<SystemFlow pair={PAIR} seed={4} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const type = (text: string) => {
  const i = host.querySelector<HTMLInputElement>(".line-input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, text);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const add = (text: string) => { type(text); click(button("Add line")); };
const marks = () => [...host.querySelectorAll("[data-line][data-mark]")].map((e) => e.getAttribute("data-mark"));

describe("[SOE-SCREEN] the One column screen", () => {
  it("[SOE-SCREEN] numbers the pair, and shows no mark until Submit, which needs both letters", () => {
    expect(host.textContent).toContain("(1)");
    expect(host.textContent).toContain("(2)");
    click(button("Start"));
    for (const l of ["2x = 6", "x = 3"]) {
      add(l);
      expect(button("Submit").disabled).toBe(true);
    }
    expect(marks().every((m) => m === "none")).toBe(true);
    type("y = 2");
    expect(button("Submit").disabled).toBe(false);
    click(button("Submit"));
    expect(marks()).toEqual(["correct", "correct", "correct"]);
    expect(host.textContent).toContain("SOLVED");
    expect(host.querySelector('a[href="/student?type=systems&seed=5"]')).not.toBeNull();
  });

  it("[SOE-SCREEN] crosses the first wrong line, and changing it clears the marks", () => {
    click(button("Start"));
    for (const l of ["4x = 16", "x = 4"]) add(l);
    type("y = 1");
    click(button("Submit"));
    expect(marks()).toEqual(["mistake", "follow", "follow"]);
    expect(host.textContent).not.toContain("SOLVED");
    click(host.querySelector('[data-line="1"]')!);
    expect(host.querySelector<HTMLInputElement>(".line-input")!.value).toBe("4x = 16");
    expect(marks().every((m) => m === "none")).toBe(true);
  });

  it("[SOE-SCREEN] clicking a line keeps the one being typed", () => {
    click(button("Start"));
    add("2x = 6");
    type("x = 3");
    click(host.querySelector('[data-line="1"]')!);
    click(button("Save line"));
    expect(host.querySelectorAll("[data-mark=none]").length).toBe(3); // two lines and the empty one
  });

  it("[SOE-SCREEN] a line it can't read is dashed with a reason, never crossed", () => {
    click(button("Start"));
    type("(1) + (2)");
    click(button("Submit"));
    expect(marks()).toContain("unreadable");
    expect(marks()).not.toContain("mistake");
    expect(host.textContent).toContain("write just the equation you get");
    expect(whyUnreadablePair("2z = 4")).toBe("this question uses x and y");
    expect(whyUnreadablePair("2x + 3")).toBe("this line needs an = sign");
  });

  it("[SOE-SCREEN] both letters are set as maths", () => {
    expect([...host.querySelectorAll(".tm-var")].map((e) => e.textContent)).toEqual(["x", "y", "x", "y"]);
  });

  it("[SOE-SCREEN] nothing a student types crashes the screen", () => {
    const rng = makeRng(3);
    const bits = ["x", "y", "2", "0", "+", "-", "*", "/", "(", ")", "=", " ", ",", "and", "z", "no solution", "true"];
    for (let i = 0; i < 1500; i++) {
      const pair = makePair(i).pair;
      const lines = Array.from({ length: rng.int(1, 4) }, () => Array.from({ length: rng.int(1, 8) }, () => rng.pick(bits)).join(""));
      const row = (t: string, k: number) => ({ key: String(k), lhs: t, eq: "=", rhs: "" });
      expect(() => {
        canSubmitPair(pair, lines);
        renderToStaticMarkup(<Working problem={pair.map(row)} rows={lines.map(row)} marking={markPair(pair, lines)} />);
      }, JSON.stringify(lines)).not.toThrow();
    }
  });
});

describe("[SOE-RENAME] the names teachers see", () => {
  it("[SOE-RENAME] four names change and their ids stay", () => {
    expect(["combine-unlike", "minus-bracket", "distribute-first", "transpose-sign"].map((id) => TEACHER_WORDING[id]!.name)).toEqual([
      "Joined unlike terms", "Minus only hit the first term", "Multiplied only the first term", "Moved a term, kept its sign",
    ]);
  });
});
