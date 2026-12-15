// @vitest-environment happy-dom
// DOM tests: render with react-dom/client so state and re-renders are real (renderToStaticMarkup can't click).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Tutor } from "../components/Tutor";
import { markWorking } from "../lib/marks";
import { planFor } from "../lib/tutor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const PROBLEM = "12x - 20 = 4x - 44";
const LINES = ["12x + 4x = -44 + 20"];
const m = markWorking(PROBLEM, LINES);
if (m.kind !== "marked") throw new Error("unreadable");
const plan = planFor(PROBLEM, LINES, m)!;

let host: HTMLDivElement;
let root: Root;
const render = (label: string | null | undefined) =>
  act(() => root.render(<Tutor plan={plan} label={label} onFix={noop} onMove={noop} onRewrite={noop} onStep={noop} />));
const tile = (name: string) => {
  const b = host.querySelector<HTMLButtonElement>(`button[aria-label="${/ sign before /.test(name) ? name : `term ${name}`}"]`);
  if (!b) throw new Error(`no tile "${name}"`);
  return b;
};
const say = (sel: string) => (host.querySelector(sel)?.textContent ?? "").replace(/\s+/g, " ").trim();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("[S-LABEL] wording never changes on screen when the label lands late", () => {
  it("[S-LABEL] Fix it prompt keeps its wording when the label arrives after it shows", () => {
    render(undefined);
    act(() => tile("plus sign before 4x").click());
    const before = say(".prompt");
    expect(before).toContain("What should +4x be?");
    render("transpose-sign");
    expect(say(".prompt")).toBe(before);
  });
  it("[S-LABEL] the nudge after a wrong tap keeps its wording when the label arrives after it shows", () => {
    render(undefined);
    act(() => tile("12x").click());
    const before = say(".tut-hint");
    expect(before).not.toBe("");
    render("transpose-sign");
    expect(say(".tut-hint")).toBe(before);
  });
});

describe("[S-GUIDED] Fix it keeps Find it's tiles", () => {
  it("[S-GUIDED] after the right tap the tile row stays on top, the tapped sign marked and nothing tappable; Fix it below", () => {
    render(null);
    act(() => tile("4x").click()); // the number is not the mistake here: the sign is
    expect(say(".tut-step")).toBe("[ 1 / 2 ]");
    act(() => tile("plus sign before 4x").click());
    const halves = host.querySelectorAll(".tutor.halves > .tut-half");
    expect(halves).toHaveLength(2);
    const tiles = [...halves[0]!.querySelectorAll<HTMLButtonElement>(".tut-tile")];
    expect(tiles.map((t) => t.textContent)).toEqual(["12x", "+", "4x", "−", "44", "+", "20"]);
    expect(tiles.every((t) => t.disabled)).toBe(true);
    expect(tiles.filter((t) => t.classList.contains("sel")).map((t) => t.getAttribute("aria-label"))).toEqual(["plus sign before 4x"]);
    expect(tiles.filter((t) => t.classList.contains("tried")).map((t) => t.textContent)).toEqual(["4x"]);
    expect(halves[1]!.textContent).toContain("What should +4x be?");
    expect(halves[1]!.querySelector(".tut-input")).not.toBeNull();
  });
});
