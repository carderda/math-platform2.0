"use client";

import { useEffect, useMemo, useState } from "react";
import { type Choice, type Fixed, type TutorPlan, choicesFor, effectiveLabel, fixFor, sideOf } from "../lib/tutor";
import { FIND_PROMPT, REWRITE_HINT, REWRITE_PROMPT, SOLVED_FIX_PROMPT, type Segment, WORDING, WRONG_TAP, fill, wordingFor } from "../lib/tutor-wording";
import { TypedMath } from "./TypedMath";

export type TutorStep = "find" | "fix" | "rewrite";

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
 * student taps the term that went wrong; Fix it offers four choices for it. No skip, no "tell me" (SPEC 2.3).
 * `label` is the classifier's answer: undefined while it is still coming, null when there is none.
 */
// @spec S-GUIDED
export function Tutor({
  plan,
  label,
  onFix,
  onRewrite,
  onStep,
  onEvent,
}: {
  plan: TutorPlan;
  label: string | null | undefined;
  onFix: (fixed: Fixed) => void;
  onRewrite: () => void;
  onStep: (s: TutorStep) => void;
  /** Plain-words log of what the student does, for the teacher's live view (T-PUSH). */
  onEvent?: (say: string) => void;
}) {
  const [step, setStep] = useState<TutorStep>(plan.kind === "rewrite" ? "rewrite" : plan.skipFind ? "fix" : "find");
  const [tried, setTried] = useState<number[]>([]);
  // The label follows the classifier until the student's first pick, then freezes, so the choices never change
  // under the student's finger but a late answer still shapes them.
  const [frozen, setFrozen] = useState<string | null | undefined>(undefined);
  const fixLabel = frozen !== undefined ? frozen : effectiveLabel(plan, label);
  const [picked, setPicked] = useState<number | null>(null);
  const [wrongPicks, setWrongPicks] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  useEffect(() => onStep(step), [step, onStep]);

  const vars = {
    term: plan.kind === "term" ? plan.terms[plan.target]!.text : "",
    prev: plan.prev,
    side: sideOf(plan),
  };
  const choices: Choice[] = useMemo(() => (plan.kind === "term" ? choicesFor(plan, fixLabel) : []), [plan, fixLabel]);

  if (plan.kind === "rewrite") {
    const hint = label && label !== "arithmetic-slip" && WORDING[label] ? WORDING[label]!.fixHint : REWRITE_HINT;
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

  // Fix it
  const w = wordingFor(fixLabel);
  const prompt = plan.skipFind ? SOLVED_FIX_PROMPT : w.fixPrompt;
  const check = () => {
    if (picked === null || done) return;
    const c = choices[picked]!;
    if (c.right) {
      onEvent?.("Picked the right fix");
      setDone(true);
      onFix(fixFor(plan, fixLabel));
    } else {
      onEvent?.("Picked a wrong fix");
      setWrongPicks((ws) => [...ws, picked]);
      setPicked(null);
    }
  };
  return (
    <div className="tutor">
      <p className="tut-step">{plan.skipFind ? "[ 1 / 1 ]" : "[ 2 / 2 ]"}</p>
      <p className="prompt">
        <Say segs={fill(prompt, vars)} />
      </p>
      <div className="tut-opts" role="radiogroup" aria-label="choices">
        {choices.map((c, i) => {
          const out = wrongPicks.includes(i);
          return (
            <button
              key={c.text}
              role="radio"
              aria-checked={picked === i}
              aria-disabled={out}
              className={`tut-opt${picked === i ? " sel" : ""}${out ? " out" : ""}`}
              onClick={() => {
                if (out || done) return;
                if (frozen === undefined) setFrozen(fixLabel);
                setPicked(i);
              }}
            >
              <TypedMath text={c.text.replace(/−/g, "-")} />
            </button>
          );
        })}
      </div>
      <div className="btnrow">
        <button className="btn primary" onClick={check} disabled={picked === null || done}>
          Check
        </button>
      </div>
      {wrongPicks.length ? (
        <p className="tut-hint" role="status">
          Not that one. <Say segs={fill(w.fixHint, vars)} />
        </p>
      ) : null}
    </div>
  );
}
