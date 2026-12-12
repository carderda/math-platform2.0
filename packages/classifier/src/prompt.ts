// @spec C-PROMPT
import type { CheckFacts, Domain, Working } from "./domain";

/**
 * "pipeline": the checker has found a wrong line and the classifier only names the misconception behind it.
 * "alone": the classifier sees the working with no checker facts and may also answer "correct"
 * (used to measure the LLM's own false-alarm rate on correct work).
 */
export type Mode = "pipeline" | "alone";
export const CORRECT = "correct";

export interface ClassifyRequest {
  readonly system: string;
  readonly user: string;
  /** The labels the answer must be one of. */
  readonly labels: readonly string[];
  /** Who this is for, e.g. "h01/pipeline"; stored with recordings, not part of the prompt. */
  readonly tag?: string;
}

export function systemPrompt(domain: Domain): string {
  const list = domain.labels.map((l) => `- ${l.id}: ${l.about}`).join("\n");
  return [
    `You diagnose mistakes in students' worked solutions. Topic: ${domain.topic}.`,
    "",
    "Each answer is one label from this list (taxonomy " + domain.taxonomyVersion + "):",
    list,
    "",
    "Judge the first mistake only. Later lines that carry that mistake forward are not new mistakes.",
    "Pick the label that explains how the student got the wrong line from the line before it. If the method",
    "is right and only a calculation is off, the label is arithmetic-slip. If no label explains the line, answer",
    "no-match: an honest no-match is better than a forced label.",
    'Give a one-sentence reason a teacher could read, naming the line and what went wrong.',
  ].join("\n");
}

function numbered(w: Working): string {
  return w.steps.map((s, i) => `  ${i + 1}. ${s}`).join("\n");
}

export function buildRequest(domain: Domain, w: Working & { id?: string }, mode: Mode, facts?: CheckFacts): ClassifyRequest {
  const tag = w.id ? `${w.id}/${mode}` : undefined;
  const head = `Problem: ${w.problem}\nStudent working:\n${numbered(w)}`;
  if (mode === "alone") {
    return {
      system: systemPrompt(domain),
      user: `${head}\n\nIf every line follows from the one before and the final answer is right, answer "${CORRECT}". Otherwise name the label for the first mistake.`,
      labels: [...domain.labels.map((l) => l.id), CORRECT],
      tag,
    };
  }
  if (!facts || facts.firstWrongLine === null) throw new Error("pipeline mode needs a checker-found wrong line");
  const term = facts.wrongTerm
    ? `The term that differs is "${facts.wrongTerm.text}". With only that term fixed the line would read: ${facts.wrongTerm.correctedLine}`
    : "No single term could be pinned down; a term may have been dropped or changed together with another.";
  return {
    system: systemPrompt(domain),
    user: [
      head,
      "",
      `A step checker has verified that line ${facts.firstWrongLine} is the first wrong line.`,
      `  Line before it: ${facts.previousLine}`,
      `  Wrong line: ${facts.wrongLine}`,
      `  ${term}`,
      "",
      `Name the label for the mistake in line ${facts.firstWrongLine}.`,
    ].join("\n"),
    labels: domain.labels.map((l) => l.id),
    tag,
  };
}
