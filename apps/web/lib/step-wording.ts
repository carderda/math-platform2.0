import type { StepTip } from "@mf/engine";
import { type Marking, workingLines } from "./marks";

/**
 * Plain words for the step grader's verdicts (SPEC 2a), written for a Year 7 student. One sentence each; the
 * page already shows where (the dashed gap, the boxed row, the dashed x = ? line).
 */

// @spec G-UNFINISHED
export function stateNote(m: Extract<Marking, { kind: "marked" }>, rawLines: readonly string[]): string {
  const lines = workingLines(rawLines);
  const extra = m.marks.includes("op-extra") ? " The EXTRA MOVE row doesn’t cancel any term, so it adds a step." : "";
  switch (m.state) {
    case "unfinished":
      return `Every step is right. Keep going until x is on its own.${extra}`;
    case "simplify": {
      const last = lines[lines.length - 1] ?? "";
      const [l, r] = last.split("=").map((t) => t.trim());
      const num = /^x$/i.test(l ?? "") ? r : l;
      return `Right. Now simplify ${num?.replace(/-/g, "−") ?? "the number"}.${extra}`;
    }
    case "gaps":
      return `Every line is right, but show each move: click the dashed gap and write what you did to both sides.${extra}`;
    case "op-problem": {
      const w = m.marks.indexOf("op-wrong-op");
      if (w >= 0) {
        const row = (lines[w] ?? "").trim().split(/\s{2,}|\s(?=[+\-−×÷*/])/)[0] ?? "";
        return `${row.replace(/-/g, "−")} doesn’t undo it. Use the opposite: ${m.undo?.[w] ?? "the opposite operation"} on both sides. Click the row in the box to change it.`;
      }
      const bad = m.marks.find((k) => k === "op-one-side" || k === "op-mismatch" || k === "op-invalid");
      const why =
        bad === "op-one-side"
          ? "Whatever you do to one side, do to the other side too."
          : bad === "op-mismatch"
            ? "Do the same thing to both sides."
            : "Multiplying or dividing both sides by 0 doesn’t keep them equal.";
      return `${why} Click the row in the box to change it.`;
    }
    default:
      return "";
  }
}

/** G-TIP wording: [lead-in, maths, follow-on] pieces so the maths can be typeset. */
// @spec G-TIP
export function tipParts(tip: StepTip): { text: string; math?: boolean }[] {
  if (tip.kind === "collect")
    return [
      { text: "After " },
      { text: tip.op, math: true },
      { text: ", collect " },
      { text: tip.terms, math: true },
      { text: " straight away: write " },
      { text: tip.next, math: true },
      { text: " as the next line. One line fewer." },
    ];
  return [
    { text: `Right, in ${tip.used} moves. ${tip.needed} would do: ` },
    { text: tip.op, math: true },
    { text: " doesn’t cancel any term." },
  ];
}
