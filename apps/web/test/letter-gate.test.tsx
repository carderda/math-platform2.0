// @vitest-environment happy-dom
/**
 * V-SCREENS, the gate: the student's page in y must be the page in x with only the letter changed, at every step of
 * a spread of benchmark and held-out workings, with its mistake named, through the whole tutor. It reads everything on the
 * page, so a new box or sentence that forgets the question's letter fails here without a test of its own.
 */
import { readFileSync } from "node:fs";
import { swapLetter } from "@mf/engine";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudentFlow } from "../components/StudentFlow";
import { TeacherBoard } from "../components/TeacherBoard";
import { TEACHER_WORDING } from "../lib/teacher-wording";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Item { id: string; problem: string; steps: string[] }
const items = ["benchmark", "heldout-v1"].flatMap((f) => (JSON.parse(readFileSync(`data/benchmark/${f}.json`, "utf8")) as { items: Item[] }).items);
const LABELS = [null, ...Object.keys(TEACHER_WORDING)];

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
afterEach(() => vi.unstubAllGlobals());

/** What a person or a screen reader gets from `host`, with the question's letter written as x and any stray x shown. */
function read(host: HTMLElement, letter: string): string {
  const parts: string[] = [];
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) parts.push(walk.currentNode.textContent ?? "");
  for (const e of host.querySelectorAll("*")) for (const a of ["aria-label", "aria-description", "placeholder", "title", "alt"]) parts.push(e.getAttribute(a) ?? "");
  for (const i of host.querySelectorAll("input")) parts.push(i.value);
  const lone = (l: string) => new RegExp(`(?<![a-z'’])${l}(?![a-z])`, "gi");
  return parts
    .map((p) => (letter === "x" ? p : p.replace(lone("x"), "«STRAY X»").replace(lone(letter), "x")).replace(/\b([Aa])n (?=x(?![a-z]))/g, "$1 "))
    .join("")
    .replace(/\s+/g, "");
}

/** One student's whole visit in `letter`: what the page says after each thing they do. */
async function visit(item: Item, letter: string, label: string | null): Promise<string[]> {
  vi.stubGlobal("fetch", async () => ({ json: async () => ({ label }) }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const seen: string[] = [];
  const note = () => seen.push(read(host, letter));
  const press = async (b: HTMLButtonElement | null | undefined) => { if (!b || b.disabled) return false; await act(async () => b.click()); note(); return true; };
  const named = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name);
  const type = (x: string) => {
    const input = host.querySelector("input");
    if (!input) return;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, swapLetter(x, letter));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    note();
  };
  act(() => root.render(<StudentFlow problem={swapLetter(item.problem, letter)} seed={1} />));
  note();
  await press(named("Start"));
  for (const l of [...item.steps, "x = 97"]) { type(l); await press(named("Add line")); }
  await press(named("Submit"));
  for (let i = 0; i < 12 && !host.querySelector(".tut-input"); i++) if (!(await press([...host.querySelectorAll<HTMLButtonElement>(".tut-tile")].find((b) => !b.disabled && !b.className.includes("tried"))))) break;
  for (const a of ["5x", "98", "true", "false", "all x", "no solution"]) { if (!host.querySelector(".tut-input")) break; type(a); await press(named("Check")); }
  act(() => root.unmount());
  host.remove();
  return seen;
}

describe("[V-SCREENS] the gate: only the question's own letter reaches the screen", () => {
  it.each(LABELS)("[V-SCREENS] student and tutor, mistake named %s", async (label) => {
    // Every second working when nothing is named, and a spread of them for each name.
    let tutored = 0;
    for (const item of items.filter((_, i) => i % (label === null ? 2 : 8) === 0)) {
      const x = await visit(item, "x", label), y = await visit(item, "y", label);
      expect(y, item.id).toEqual(x);
      if (x.length > item.steps.length * 2 + 6) tutored++;
    }
    expect(tutored).toBeGreaterThan(3);
  }, 120_000);

  it("[V-SCREENS] the class board, with every student's panel open in turn", async () => {
    const board = async (letter: string) => {
      const host = document.body.appendChild(document.createElement("div"));
      const root = createRoot(host);
      await act(async () => root.render(<TeacherBoard classId="8B" letter={letter} />));
      const seen = [read(host, letter)];
      for (let i = 0; i < host.querySelectorAll("button").length; i++) {
        const b = host.querySelectorAll("button")[i]!;
        if (/^Help/.test(b.textContent ?? "")) continue;
        await act(async () => b.click());
        seen.push(read(host, letter));
      }
      act(() => root.unmount());
      host.remove();
      return seen;
    };
    vi.useFakeTimers({ now: 1_000_000, toFake: ["Date"] });
    const x = await board("x"), y = await board("y");
    vi.useRealTimers();
    expect(y).toEqual(x);
    expect(new Set(x).size).toBeGreaterThan(5);
  });
});
