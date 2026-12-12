// @spec C-EVAL
import type { Classifier } from "./classify";
import type { Domain, LabeledWorking } from "./domain";
import { CORRECT, buildRequest } from "./prompt";

export interface Interval {
  lo: number;
  hi: number;
}

// @spec C-CI95
/** Wilson score interval for k successes in n trials (default 95%). Honest at small n, unlike p ± z·se. */
export function wilson(k: number, n: number, z = 1.959964): Interval {
  if (n === 0) return { lo: 0, hi: 1 };
  const p = k / n;
  const z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

export interface Rate {
  k: number;
  n: number;
  rate: number;
  ci95: Interval;
}
const rate = (k: number, n: number): Rate => ({ k, n, rate: n ? k / n : 0, ci95: wilson(k, n) });

// @spec C-CONFUSION
export interface Confusion {
  /** Row and column order: true labels down, predicted labels across. */
  labels: string[];
  /** counts[i][j] = items whose true label is labels[i] and predicted label is labels[j]. */
  counts: number[][];
}

export function confusion(pairs: readonly { truth: string; predicted: string }[], labels: readonly string[]): Confusion {
  const order = [...labels];
  for (const p of pairs) for (const l of [p.truth, p.predicted]) if (!order.includes(l)) order.push(l);
  const counts = order.map(() => order.map(() => 0));
  for (const p of pairs) {
    const row = counts[order.indexOf(p.truth)] as number[];
    const j = order.indexOf(p.predicted);
    row[j] = (row[j] ?? 0) + 1;
  }
  return { labels: order, counts };
}

export interface ItemResult {
  id: string;
  truth: string;
  predicted: string;
  /** "checker" when the checker found no wrong line, so the classifier was never asked. */
  source: "classifier" | "checker";
  reason: string;
  /** The classifier thought before answering (absent when the checker answered). */
  thought?: boolean;
}

export interface SetResult {
  accuracy: Rate;
  confusion: Confusion;
  items: ItemResult[];
}

export interface EvalReport {
  domain: string;
  taxonomyVersion: string;
  model: string;
  /** Top-1 label accuracy on wrong workings, through the full pipeline (checker, then classifier). */
  sets: Record<string, SetResult>;
  // @spec C-FALSEALARM
  falseAlarm: {
    /** Correct workings the pipeline flags with any mistake (the checker gates the classifier). */
    pipeline: Rate & { items: ItemResult[] };
    /** Correct workings the classifier alone, with no checker facts, labels as a mistake. */
    classifierAlone: Rate & { items: ItemResult[] };
  };
}

/** Full pipeline on one working: the checker decides whether there is a mistake, the classifier names it. */
async function pipeline(domain: Domain, w: LabeledWorking, classify: Classifier): Promise<ItemResult> {
  const facts = domain.check(w);
  if (facts.firstWrongLine === null) return { id: w.id, truth: w.label, predicted: CORRECT, source: "checker", reason: "checker found no wrong line" };
  if (facts.ruleLabel) return { id: w.id, truth: w.label, predicted: facts.ruleLabel, source: "checker", reason: facts.ruleLabel === "equals-chain" ? `line ${facts.firstWrongLine} chains = signs` : `line ${facts.firstWrongLine} is a wrong-opposite row` };
  const out = await classify(buildRequest(domain, w, "pipeline", facts));
  return { id: w.id, truth: w.label, predicted: out.label, source: "classifier", reason: out.reason, thought: out.thought };
}

async function scoreSet(domain: Domain, items: readonly LabeledWorking[], classify: Classifier): Promise<SetResult> {
  const results: ItemResult[] = [];
  for (const w of items) results.push(await pipeline(domain, w, classify)); // sequential: small n, keeps rate limits and recordings simple
  return {
    accuracy: rate(results.filter((r) => r.predicted === r.truth).length, results.length),
    confusion: confusion(results, [...domain.labels.map((l) => l.id), CORRECT]),
    items: results,
  };
}

export interface EvalInput {
  /** Named sets of wrong workings, scored for accuracy (e.g. heldout, dev). */
  wrong: Record<string, readonly LabeledWorking[]>;
  /** Correct workings, for the false-alarm rates. */
  correct: readonly LabeledWorking[];
}

export async function runEval(domain: Domain, input: EvalInput, classify: Classifier, model: string): Promise<EvalReport> {
  const sets: Record<string, SetResult> = {};
  for (const [name, items] of Object.entries(input.wrong)) sets[name] = await scoreSet(domain, items, classify);

  const viaPipeline: ItemResult[] = [];
  const alone: ItemResult[] = [];
  for (const w of input.correct) {
    viaPipeline.push(await pipeline(domain, w, classify));
    const out = await classify(buildRequest(domain, w, "alone"));
    alone.push({ id: w.id, truth: w.label, predicted: out.label, source: "classifier", reason: out.reason, thought: out.thought });
  }
  const flagged = (rs: ItemResult[]) => rs.filter((r) => r.predicted !== CORRECT).length;
  return {
    domain: domain.id,
    taxonomyVersion: domain.taxonomyVersion,
    model,
    sets,
    falseAlarm: {
      pipeline: { ...rate(flagged(viaPipeline), viaPipeline.length), items: viaPipeline },
      classifierAlone: { ...rate(flagged(alone), alone.length), items: alone },
    },
  };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const fmt = (r: Rate) => `${r.k}/${r.n} = ${pct(r.rate)} (95% CI ${pct(r.ci95.lo)}–${pct(r.ci95.hi)})`;

function thinkingLine(r: EvalReport): string {
  const calls = [...Object.values(r.sets).flatMap((s) => s.items), ...r.falseAlarm.pipeline.items, ...r.falseAlarm.classifierAlone.items].filter(
    (i) => i.source === "classifier",
  );
  const thought = calls.filter((i) => i.thought).length;
  const wrongUnthought = Object.values(r.sets).flatMap((s) => s.items).filter((i) => i.source === "classifier" && !i.thought && i.predicted !== i.truth).length;
  return `${thought}/${calls.length} calls (wrong answers without thinking: ${wrongUnthought})`;
}

/** Markdown summary of a report (written to data/eval/report.md). */
export function reportMarkdown(r: EvalReport): string {
  const out: string[] = [
    `# Classifier eval`,
    "",
    `Domain \`${r.domain}\`, taxonomy \`${r.taxonomyVersion}\`, model \`${r.model}\`. Generated by \`npm run eval\` from recorded answers; do not edit by hand.`,
    "",
    "| Set | Top-1 accuracy (Wilson 95% CI) |",
    "|---|---|",
    ...Object.entries(r.sets).map(([name, s]) => `| ${name} | ${fmt(s.accuracy)} |`),
    "",
    "| False alarms on correct work | Rate (Wilson 95% CI) |",
    "|---|---|",
    `| Pipeline (checker gates the classifier) | ${fmt(r.falseAlarm.pipeline)} |`,
    `| Classifier alone (no checker facts) | ${fmt(r.falseAlarm.classifierAlone)} |`,
    "",
    `Thinking: the classifier thought before answering on ${thinkingLine(r)}.`,
  ];
  // T-EVAL: how often a line no label explains is called that honestly, rather than forced into a label.
  const nm = Object.values(r.sets).flatMap((s) => s.items).filter((i) => i.truth === "no-match");
  if (nm.length) out.push("", `No-match recall: ${fmt(rate(nm.filter((i) => i.predicted === "no-match").length, nm.length))}.`);
  const forced = Object.values(r.sets).flatMap((s) => s.items).filter((i) => i.truth !== "no-match" && i.predicted === "no-match").length;
  if (nm.length) out.push(`Known mistakes answered no-match: ${forced}.`);
  for (const [name, s] of Object.entries(r.sets)) {
    const used = s.confusion.labels.filter((_, i) => s.confusion.counts[i]!.some((c) => c) || s.confusion.counts.some((row) => row[i]));
    const idx = used.map((l) => s.confusion.labels.indexOf(l));
    out.push("", `## Confusion matrix: ${name} (rows true, columns predicted)`, "", `| | ${used.join(" | ")} |`, `|---|${used.map(() => "---").join("|")}|`);
    for (const i of idx) out.push(`| **${s.confusion.labels[i]}** | ${idx.map((j) => s.confusion.counts[i]![j] || "·").join(" | ")} |`);
    const misses = s.items.filter((it) => it.predicted !== it.truth);
    if (misses.length) {
      out.push("", `Misses in ${name}:`, "");
      for (const m of misses) out.push(`- ${m.id}: true \`${m.truth}\`, predicted \`${m.predicted}\`. ${m.reason}`);
    }
  }
  return `${out.join("\n")}\n`;
}
