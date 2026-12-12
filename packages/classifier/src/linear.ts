import {
  ARITHMETIC_SLIP,
  MISCOPIED,
  NO_MATCH,
  MISCONCEPTIONS,
  MISCONCEPTION_IDS,
  TAXONOMY_VERSION,
  checkSolution,
  expectedBefore,
  generateWrongSolutions,
  wrongTerm,
} from "@mf/engine";
import type { CheckFacts, Domain, LabelDef, LabeledWorking, Working } from "./domain";

const labels: LabelDef[] = [
  ...MISCONCEPTION_IDS.map((id) => ({ id, name: MISCONCEPTIONS[id].name, about: MISCONCEPTIONS[id].about, misconception: true })),
  {
    id: ARITHMETIC_SLIP,
    name: "arithmetic slip",
    about: "The method is right but a calculation the student actually did comes out wrong (3 + 5 = 9, 4x − x = 4x). Not a misconception.",
    misconception: false,
  },
  {
    // @spec T-MISCOPY
    id: MISCOPIED,
    name: "miscopied a number",
    about: "A number or term is written down differently from the line above with no calculation behind it: digits swapped or misread (21 copied as 12), or numbers swapped between terms (3x + 5 copied as 5x + 3). Not a misconception.",
    misconception: false,
  },
  {
    // @spec T-NOMATCH
    id: NO_MATCH,
    name: "didn't match a known mistake",
    about: "The wrong line fits none of the labels above, e.g. a term that appears from nowhere. Answer this rather than forcing a label that does not explain how the student got the line.",
    misconception: false,
  },
];

/** One-variable linear equations, on the M1 engine. */
export const linearDomain: Domain = {
  id: "linear-equations",
  taxonomyVersion: TAXONOMY_VERSION,
  labels,
  topic: "solving one-variable linear equations, one step per line",

  // The screen's grader, on the whole working (rows too), so the label is for the line the student sees crossed (G-ONE).
  check(w: Working): CheckFacts {
    const r = checkSolution(w.problem, w.steps);
    const n = r.firstWrongLine;
    if (n === null) return { firstWrongLine: null, previousLine: null, wrongLine: null, wrongTerm: null, correct: r.correct };
    const v = r.verdicts[n - 1]!;
    // The equation the wrong line follows from: the nearest equation line above it (rows skipped), or the problem.
    let previousLine = w.problem;
    for (let i = n - 2; i >= 0; i--)
      if (!r.verdicts[i]!.row) {
        previousLine = w.steps[i]!;
        break;
      }
    const wrongLine = w.steps[n - 1]!;
    if (v.chain) return { firstWrongLine: n, previousLine, wrongLine, wrongTerm: null, correct: false, ruleLabel: "equals-chain" };
    if (v.row) {
      // G-WRONGOP: the row itself names the mistake (+8x on 8x keeps the sign; −3 on 3x is the wrong operation), no call.
      const under = w.steps.find((_, j) => j >= n && !r.verdicts[j]!.row) ?? wrongLine;
      return { firstWrongLine: n, previousLine, wrongLine: under, wrongTerm: null, correct: false, ruleLabel: v.wrongOp === "same-term" ? "transpose-sign" : "wrong-inverse-op" };
    }
    // With rows above, the term is found against what they give, as the tutor does (G-ROWREF).
    const t = wrongTerm(expectedBefore(w.problem, w.steps, n) ?? previousLine, wrongLine);
    return {
      firstWrongLine: n,
      previousLine,
      wrongLine,
      wrongTerm: t ? { text: t.term.text, correctedLine: t.corrected } : null,
      correct: false,
    };
  },

  simulate({ seed, perLabel }): LabeledWorking[] {
    return generateWrongSolutions({ seed, perLabel }).items.map((i) => ({ id: i.id, problem: i.problem, steps: i.steps, label: i.label }));
  },
};
