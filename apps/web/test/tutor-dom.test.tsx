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
  const b = host.querySelector<HTMLButtonElement>(`button[aria-label="term ${name}"]`);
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
    act(() => tile("plus 4x").click());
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
