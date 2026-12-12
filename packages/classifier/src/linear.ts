import {
  ARITHMETIC_SLIP,
  MISCOPIED,
  NO_MATCH,
  MISCONCEPTIONS,
  MISCONCEPTION_IDS,
  TAXONOMY_VERSION,
  checkSolution,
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

  check(w: Working): CheckFacts {
    const r = checkSolution(w.problem, w.steps);
    const n = r.firstWrongLine;
    if (n === null) return { firstWrongLine: null, previousLine: null, wrongLine: null, wrongTerm: null, correct: r.correct };
    const previousLine = n === 1 ? w.problem : (w.steps[n - 2] as string);
    const wrongLine = w.steps[n - 1] as string;
    if (r.verdicts[n - 1]?.chain) return { firstWrongLine: n, previousLine, wrongLine, wrongTerm: null, correct: false, ruleLabel: "equals-chain" };
    const t = wrongTerm(previousLine, wrongLine);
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
