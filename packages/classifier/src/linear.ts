import {
  ARITHMETIC_SLIP,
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
    about: "The method is right but a calculation is wrong (3 + 5 = 9, 4x − x = 4x). Not a misconception.",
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
