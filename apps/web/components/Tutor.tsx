"use client";
import { nameLetter, parseEquation } from "@mf/engine";

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Fixed, type TutorPlan, answerLine, effectiveLabel, fixFor, fixRight, hintLabel, moveRight, rightTile, sideOf, tilesOf, truthOf, truthRight, whichRight } from "../lib/tutor";
import { ANSWER_PROMPT, TRUTH_HINT, TRUTH_PLACEHOLDER, WHICH_HINT, WHICH_PLACEHOLDER, WHICH_PROMPT, FIND_PROMPT, KEYS_NOTE, MOVE_PLACEHOLDER, REWRITE_HINT, REWRITE_PROMPT, SOLVED_FIX_PROMPT, type Segment, WORDING, WRONG_TAP, fill, moveHint, movePrompt, wordingFor } from "../lib/tutor-wording";
import { useLetter } from "./Letter";
import { whyUnreadable } from "../lib/marks";
import { TypedMath } from "./TypedMath";

export type TutorStep = "find" | "fix" | "rewrite" | "move";

/** Our sentence about x, said about the question's letter, in italic so "l" and "a" read as the variable. */
function prose(sentence: string, letter: string) {
  if (letter === "x") return sentence;
  return nameLetter(sentence, letter, "\u0001").split("\u0001").map((s, i) => (i ? [<i key={i}>{letter}</i>, s] : s));
}

/** Prose with the line above and the term typeset as maths. */
function Say({ segs }: { segs: Segment[] }) {
  const { letter } = useLetter();
  return (
    <>
      {segs.map((s, i) =>
        "math" in s ? (
          <span key={i} className="tut-math">
            <TypedMath text={s.math} />
          </span>
        ) : (
          <span key={i}>{prose(s.text, letter)}</span>
        ),
      )}
    </>
  );
}

/**
 * The tutor on the right page (direction A, chosen 10 Dec 2026): Find it shows the crossed line as tiles and the
 * student taps the term that went wrong; Fix it asks them to type what it should be (S-GUIDED rev 2: no choices to
 * click through). A wrong-opposite row asks for the move that undoes its term (G-UNDO). No skip, no "tell me".
 * `label` is the classifier's answer: undefined while it is still coming, null when there is none.
 */
// @spec S-GUIDED
/** The line's tiles on one line, always: sized down until they fit the page, and refitted when it changes width. */
// @spec S-GUIDED
function TileRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    let size = 26;
    el.classList.remove("scrolls");
    el.style.setProperty("--tile", `${size}px`);
    while (el.scrollWidth > el.clientWidth && size > 13) el.style.setProperty("--tile", `${--size}px`);
    if (el.scrollWidth > el.clientWidth) el.classList.add("scrolls"); // a line far too long: slides sideways, still one line
  };
  useLayoutEffect(fit);
  useEffect(() => {
    const ro = new ResizeObserver(fit);
    if (ref.current) ro.observe(ref.current);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="tut-tiles" role="group" aria-label="the line marked ✕" ref={ref}>
      {children}
    </div>
  );
}

export function Tutor({
  plan,
  label,
  onFix,
  onMove,
  onRewrite,
  onStep,
  onEvent,
}: {
  plan: TutorPlan;
  label: string | null | undefined;
  onFix: (fixed: Fixed) => void;
  /** The right move was typed for a wrong-opposite row (G-UNDO). */
  onMove: () => void;
  onRewrite: () => void;
  onStep: (s: TutorStep) => void;
  /** Plain-words log of what the student does, for the teacher's live view (T-PUSH). */
  onEvent?: (say: string) => void;
}) {
  const { letter, swap, say } = useLetter();
  const [step, setStep] = useState<TutorStep>(plan.kind === "move" ? "move" : plan.kind === "rewrite" ? "rewrite" : plan.skipFind ? "fix" : "find");
  /** Tiles tapped that were fine, and the one that was the mistake (it stays marked during Fix it). */
  const [tried, setTried] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  // S-LABEL rev 1: each piece of wording takes the label known when it first shows and never changes on screen;
  // a late label shapes only what shows after it lands (the next nudge, the hint after a miss).
  const [fixLabel, setFixLabel] = useState(() => effectiveLabel(plan, label)); // Fix it's prompt and answer
  const [nudgeLabel, setNudgeLabel] = useState<string | null>(null);
  const [hintAt, setHintAt] = useState<string | null | undefined>(undefined);
  const [rewriteLabel] = useState(label);
  const [typed, setTyped] = useState("");
  const [misses, setMisses] = useState(0);
  /** V-SCREENS: the last answer used another letter. Not a miss: it says which letter, and what was typed stays to fix. */
  const [otherLetter, setOtherLetter] = useState(false);
  const inOtherLetter = (isAnswer: boolean): boolean => {
    const other = !isAnswer && letter !== "x" && whyUnreadable(typed, letter) === `This question uses ${letter}.`; // not an x meaning times
    setOtherLetter(other);
    if (other) {
      onEvent?.(`Used the wrong letter: ${swap(typed.trim())}`);
      box.current?.focus();
    }
    return other;
  };
  const [done, setDone] = useState(false);
  /** G-NONE rev 2: the true-or-false talk's second question is open. */
  const [saidTruth, setSaidTruth] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => onStep(step), [step, onStep]);
  useEffect(() => {
    if (step === "fix" || step === "move" || step === "rewrite") box.current?.focus();
  }, [step, saidTruth]);

  const vars = {
    term: plan.kind === "term" ? plan.terms[plan.target]!.text : "",
    prev: plan.prev,
    side: sideOf(plan),
  };

  /** The typed answer box and its Check button, shared by Fix it and the move step. */
  const answer = (placeholder: string, label: string, onCheck: () => void, keys = true) => (
    <>
      <div className="tut-answer">
        <input
          ref={box}
          className="tut-input"
          value={swap(typed)}
          onChange={(e) => setTyped(swap(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onCheck();
            }
          }}
          placeholder={placeholder}
          maxLength={24}
          autoComplete="off"
          spellCheck={false}
          aria-label={label}
          disabled={done}
        />
        <button className="btn primary" onClick={onCheck} disabled={!typed.trim() || done}>
          Check
        </button>
      </div>
      {keys ? <p className="tut-keys">{KEYS_NOTE}</p> : null}
      {otherLetter ? (
        <p className="tut-hint" role="status">
          This question uses <i>{letter}</i>.
        </p>
      ) : null}
    </>
  );

  if (plan.kind === "move") {
    const check = () => {
      if (!typed.trim() || done) return;
      const right = moveRight(plan, typed);
      if (inOtherLetter(right)) return;
      if (right) {
        onEvent?.("Typed the right move");
        setDone(true);
        onMove();
      } else {
        onEvent?.(`Typed a wrong move: ${swap(typed.trim())}`);
        setMisses((n) => n + 1);
        setTyped("");
        box.current?.focus();
      }
    };
    return (
      <div className="tutor">
        <p className="tut-step">[ 1 / 1 ]</p>
        <p className="prompt">
          <Say segs={movePrompt(plan.aimed, plan.why, plan.wrong)} />
        </p>
        {answer(MOVE_PLACEHOLDER, "the move that undoes it", check)}
        {misses && !otherLetter ? (
          <p className="tut-hint" role="status">
            {moveHint(plan.why)}
          </p>
        ) : null}
      </div>
    );
  }

  if (plan.kind === "rewrite" && numbersOnly(plan.prev)) {
    // G-NONE rev 2: after a numbers-only line, a typed talk: is it true or false, then which x make it true.
    // Neither question shows the rule; the right answer is written into the line, as Fix it does.
    const truth = truthOf(plan.prev) ? "true" : "false";
    const check = () => {
      if (!typed.trim() || done) return;
      // True or false has no variable in it: T, f, y (yes) and n (no) are answers whatever the question's letter.
      const right = saidTruth ? whichRight(plan.prev, typed) : truthRight(plan.prev, swap(typed));
      if (inOtherLetter(right || !saidTruth)) return;
      onEvent?.(`${right ? "Typed the right" : "Typed a wrong"} ${saidTruth ? "answer" : "true or false"}: ${swap(typed.trim())}`);
      setTyped("");
      if (!right) {
        setMisses((n) => n + 1);
        box.current?.focus();
      } else if (!saidTruth) {
        setMisses(0);
        setSaidTruth(true);
      } else {
        setDone(true);
        const line = answerLine(plan.prev);
        onFix({ line, start: 0, end: 0, from: { start: 0, end: plan.wrong.length } });
      }
    };
    return (
      <div className="tutor">
        <p className="tut-step">{saidTruth ? "[ 2 / 2 ]" : "[ 1 / 2 ]"}</p>
        <p className="prompt">
          <Say segs={fill(saidTruth ? WHICH_PROMPT[truth] : ANSWER_PROMPT, vars)} />
        </p>
        {answer(saidTruth ? WHICH_PLACEHOLDER : TRUTH_PLACEHOLDER, saidTruth ? say("which values of x") : "true or false", check, false)}
        {misses && !otherLetter ? (
          <p className="tut-hint" role="status">
            <Say segs={fill(saidTruth ? WHICH_HINT[truth] : TRUTH_HINT, vars)} />
          </p>
        ) : null}
      </div>
    );
  }

  if (plan.kind === "rewrite") {
    const hint = rewriteLabel && rewriteLabel !== "arithmetic-slip" && WORDING[rewriteLabel] ? WORDING[rewriteLabel]!.fixHint : REWRITE_HINT;
    return (
      <div className="tutor">
        <p className="prompt">
          <Say segs={fill(REWRITE_PROMPT, vars)} />
        </p>
        <p className="tut-hint">
          <Say segs={fill(hint, vars)} />
        </p>
        <div className="btnrow">
          <button className="btn primary" onClick={onRewrite}>
            Rewrite this line
          </button>
        </div>
      </div>
    );
  }

  // Find it's tiles: each term, its sign a tile of its own. They stay on the page, top half, during Fix it.
  const tiles = plan.kind === "term" ? tilesOf(plan.terms) : [];
  const firstRhs = plan.kind === "term" ? tiles.findIndex((t) => plan.terms[t.term]!.side === "rhs") : -1;
  const speak = (x: string) => swap(x).replace(/[-−]/g, " minus ").replace(/\+/g, " plus ").replace(/\s+/g, " ").trim();
  const tileRow = (onTap: ((i: number) => void) | null) => (
    <TileRow>
      {tiles.map((t, i) => {
        const state = i === picked ? " sel" : tried.includes(i) ? " tried" : "";
        return (
          <span key={i} className="tut-tilewrap">
            {i === firstRhs ? <span className="tut-eq">=</span> : null}
            <button
              className={`tut-tile${state}`}
              onClick={onTap ? () => onTap(i) : undefined}
              disabled={!onTap}
              aria-disabled={tried.includes(i)}
              aria-label={t.part === "sign" ? `${speak(t.text)} sign before ${speak(tiles[i + 1]!.text)}` : `term ${speak(t.text)}`}
            >
              <TypedMath text={t.text} />
            </button>
          </span>
        );
      })}
    </TileRow>
  );

  if (step === "find") {
    const w = wordingFor(nudgeLabel);
    const nudge = tried.length === 0 ? null : tried.length === 1 ? w.nudge1 : w.nudge2;
    const right = rightTile(plan, tiles);
    const tap = (i: number) => {
      if (i === right) {
        onEvent?.("Found the wrong term");
        setFixLabel(effectiveLabel(plan, label));
        setPicked(i);
        setStep("fix");
      } else if (!tried.includes(i)) {
        onEvent?.(tiles[i]!.part === "sign" ? "Tapped a sign that was fine" : "Tapped a term that was fine");
        setNudgeLabel(effectiveLabel(plan, label));
        setTried((t) => [...t, i]);
      }
    };
    return (
      <div className="tutor">
        <p className="tut-step">[ 1 / 2 ]</p>
        <p className="prompt">{FIND_PROMPT}</p>
        {tileRow(tap)}
        {nudge ? (
          <p className="tut-hint" role="status">
            {WRONG_TAP} <Say segs={fill(nudge, vars)} />
          </p>
        ) : null}
      </div>
    );
  }

  // Fix it: typed, checked exactly. A wrong answer gets the hint, never the answer (S-GUIDED rev 2).
  const w = wordingFor(fixLabel);
  const prompt = plan.skipFind ? SOLVED_FIX_PROMPT : w.fixPrompt;
  const check = () => {
    if (!typed.trim() || done) return;
    const right = fixRight(plan, fixLabel, typed);
    if (inOtherLetter(right)) return;
    if (right) {
      onEvent?.("Typed the right fix");
      setDone(true);
      onFix(fixFor(plan, fixLabel));
    } else {
      onEvent?.(`Typed a wrong fix: ${swap(typed.trim())}`);
      if (hintAt === undefined) setHintAt(hintLabel(plan, effectiveLabel(plan, label), fixLabel));
      setMisses((n) => n + 1);
      setTyped("");
      box.current?.focus();
    }
  };
  const fix = (
    <>
      <p className="tut-step">{plan.skipFind ? "[ 1 / 1 ]" : "[ 2 / 2 ]"}</p>
      <p className="prompt">
        <Say segs={fill(prompt, vars)} />
      </p>
      {answer(plan.skipFind ? "type the number" : plan.sideFix && fixLabel === "combine-unlike" ? "type the whole side" : "type the term", "what it should be", check)}
      {misses && !otherLetter ? (
        <p className="tut-hint" role="status">
          Not quite. <Say segs={fill(wordingFor(hintAt !== undefined ? hintAt : fixLabel).fixHint, vars)} />
        </p>
      ) : null}
    </>
  );
  // After Find it the tile row stays in the top half, the tapped tile marked; Fix it takes the bottom half.
  if (picked === null) return <div className="tutor">{fix}</div>;
  return (
    <div className="tutor halves">
      <div className="tut-half">{tileRow(null)}</div>
      <div className="tut-half">{fix}</div>
    </div>
  );
}

/** "3 = 5", "6 = 6": an equation with no x left (G-NONE). */
function numbersOnly(line: string): boolean {
  try {
    const e = parseEquation(line);
    return e.lhs.a.isZero() && e.rhs.a.isZero();
  } catch {
    return false;
  }
}
