"use client";
import { parseEquation } from "@mf/engine";

import { useEffect, useRef, useState } from "react";
import { type Fixed, type TutorPlan, effectiveLabel, fixFor, fixRight, moveRight, sideOf } from "../lib/tutor";
import { ANSWER_HINT, ANSWER_PROMPT, FIND_PROMPT, KEYS_NOTE, MOVE_PLACEHOLDER, REWRITE_HINT, REWRITE_PROMPT, SOLVED_FIX_PROMPT, type Segment, WORDING, WRONG_TAP, fill, moveHint, movePrompt, wordingFor } from "../lib/tutor-wording";
import { TypedMath } from "./TypedMath";

export type TutorStep = "find" | "fix" | "rewrite" | "move";

/** Prose with the line above and the term typeset as maths. */
function Say({ segs }: { segs: Segment[] }) {
  return (
    <>
      {segs.map((s, i) =>
        "math" in s ? (
          <span key={i} className="tut-math">
            <TypedMath text={s.math} />
          </span>
        ) : (
          <span key={i}>{s.text}</span>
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
  const [step, setStep] = useState<TutorStep>(plan.kind === "move" ? "move" : plan.kind === "rewrite" ? "rewrite" : plan.skipFind ? "fix" : "find");
  const [tried, setTried] = useState<number[]>([]);
  // The label follows the classifier until the student's first answer, then freezes, so the expected answer and
  // the hint never change under the student but a late answer still shapes them.
  const [frozen, setFrozen] = useState<string | null | undefined>(undefined);
  const fixLabel = frozen !== undefined ? frozen : effectiveLabel(plan, label);
  const [typed, setTyped] = useState("");
  const [misses, setMisses] = useState(0);
  const [done, setDone] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => onStep(step), [step, onStep]);
  useEffect(() => {
    if (step === "fix" || step === "move") box.current?.focus();
  }, [step]);

  const vars = {
    term: plan.kind === "term" ? plan.terms[plan.target]!.text : "",
    prev: plan.prev,
    side: sideOf(plan),
  };

  /** The typed answer box and its Check button, shared by Fix it and the move step. */
  const answer = (placeholder: string, label: string, onCheck: () => void) => (
    <>
      <div className="tut-answer">
        <input
          ref={box}
          className="tut-input"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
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
      <p className="tut-keys">{KEYS_NOTE}</p>
    </>
  );

  if (plan.kind === "move") {
    const check = () => {
      if (!typed.trim() || done) return;
      if (moveRight(plan, typed)) {
        onEvent?.("Typed the right move");
        setDone(true);
        onMove();
      } else {
        onEvent?.(`Typed a wrong move: ${typed.trim()}`);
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
        {misses ? (
          <p className="tut-hint" role="status">
            {moveHint(plan.why)}
          </p>
        ) : null}
      </div>
    );
  }

  if (plan.kind === "rewrite") {
    // G-NONE: after a numbers-only line, what's wrong is the answer drawn from it.
    const fromNumbers = numbersOnly(plan.prev);
    const hint = fromNumbers ? ANSWER_HINT : label && label !== "arithmetic-slip" && WORDING[label] ? WORDING[label]!.fixHint : REWRITE_HINT;
    return (
      <div className="tutor">
        <p className="prompt">
          <Say segs={fill(fromNumbers ? ANSWER_PROMPT : REWRITE_PROMPT, vars)} />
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

  if (step === "find") {
    const w = wordingFor(effectiveLabel(plan, label));
    const nudge = tried.length === 0 ? null : tried.length === 1 ? w.nudge1 : w.nudge2;
    const tap = (i: number) => {
      if (i === plan.target) {
        onEvent?.("Found the wrong term");
        setStep("fix");
      } else if (!tried.includes(i)) {
        onEvent?.("Tapped a term that was fine");
        setTried((t) => [...t, i]);
      }
    };
    const firstRhs = plan.terms.findIndex((t) => t.side === "rhs");
    return (
      <div className="tutor">
        <p className="tut-step">[ 1 / 2 ]</p>
        <p className="prompt">{FIND_PROMPT}</p>
        <div className="tut-tiles" role="group" aria-label="the line marked ✕">
          {plan.terms.map((t, i) => (
            <span key={i} className="tut-tilewrap">
              {i === firstRhs ? <span className="tut-eq">=</span> : null}
              <button
                className={`tut-tile${tried.includes(i) ? " tried" : ""}`}
                onClick={() => tap(i)}
                aria-disabled={tried.includes(i)}
                aria-label={`term ${t.text.replace(/-/g, " minus ").replace(/\+/g, " plus ").replace(/\s+/g, " ").trim()}`}
              >
                <TypedMath text={t.text} />
              </button>
            </span>
          ))}
        </div>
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
    if (frozen === undefined) setFrozen(fixLabel);
    if (fixRight(plan, fixLabel, typed)) {
      onEvent?.("Typed the right fix");
      setDone(true);
      onFix(fixFor(plan, fixLabel));
    } else {
      onEvent?.(`Typed a wrong fix: ${typed.trim()}`);
      setMisses((n) => n + 1);
      setTyped("");
      box.current?.focus();
    }
  };
  return (
    <div className="tutor">
      <p className="tut-step">{plan.skipFind ? "[ 1 / 1 ]" : "[ 2 / 2 ]"}</p>
      <p className="prompt">
        <Say segs={fill(prompt, vars)} />
      </p>
      {answer(plan.skipFind ? "type the number" : plan.sideFix && fixLabel === "combine-unlike" ? "type the whole side" : "type the term", "what it should be", check)}
      {misses ? (
        <p className="tut-hint" role="status">
          Not quite. <Say segs={fill(w.fixHint, vars)} />
        </p>
      ) : null}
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
