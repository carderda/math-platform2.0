import { existsSync, readFileSync } from "node:fs";
import { MISCONCEPTION_IDS } from "@mf/engine";
import { describe, expect, it } from "vitest";
import {
  CORRECT,
  ClassifierError,
  EFFORT,
  MODEL,
  type Classifier,
  type MessagesClient,
  buildRequest,
  confusion,
  linearDomain,
  liveClassifier,
  loadBenchmark,
  loadEvalInput,
  loadHeldoutV1,
  loadRecording,
  replayClassifier,
  reportMarkdown,
  requestKey,
  runEval,
  systemPrompt,
  wilson,
} from "../src";

const root = new URL("../../../", import.meta.url);
const bench = loadBenchmark(new URL("data/benchmark/benchmark.json", root).pathname);
const byId = (id: string) => [...bench.dev, ...bench.heldout, ...bench.correct].find((i) => i.id === id)!;

describe("Domain interface, linear equations [C-DOMAIN]", () => {
  it("[T-TYPES] [T-NOMATCH] exposes the 12 misconceptions plus arithmetic slip and no-match as labels, with the taxonomy version", () => {
    expect(linearDomain.labels.map((l) => l.id)).toEqual([...MISCONCEPTION_IDS, "arithmetic-slip", "miscopied", "no-match"]);
    expect(MISCONCEPTION_IDS).toHaveLength(12);
    expect(linearDomain.labels.filter((l) => !l.misconception).map((l) => l.id)).toEqual(["arithmetic-slip", "miscopied", "no-match"]);
    expect(linearDomain.taxonomyVersion).toBe("linear-misconceptions-1");
  });

  it("check() reports the first wrong line, the line before it and the wrong term", () => {
    const f = linearDomain.check(byId("d01"));
    expect(f).toMatchObject({ firstWrongLine: 1, previousLine: "4x + 7 = 2x + 19", wrongLine: "4x = 2x + 19 + 7", correct: false });
    expect(f.wrongTerm).toEqual({ text: "+ 7", correctedLine: "4x = 2x + 19 - 7" });
    const ok = linearDomain.check(bench.correct[0]!);
    expect(ok.firstWrongLine).toBeNull();
    expect(ok.correct).toBe(true);
  });

  it("simulate() yields labeled wrong workings whose labels the domain knows", () => {
    const items = linearDomain.simulate({ seed: 1, perLabel: 2 });
    const ids = new Set(linearDomain.labels.map((l) => l.id));
    expect(items.length).toBe(24); // 11 simulated misconceptions + arithmetic slip, 2 each (equals-chain is a checker rule)
    for (const it of items) expect(ids.has(it.label), it.id).toBe(true);
  });
});

describe("classifier prompt and call [C-PROMPT]", () => {
  it("system prompt lists every label with its description", () => {
    const s = systemPrompt(linearDomain);
    for (const l of linearDomain.labels) expect(s).toContain(`- ${l.id}: ${l.about}`);
  });

  it("pipeline request gives the checker's wrong line and wrong term, and allows only the domain labels", () => {
    const w = byId("d01");
    const r = buildRequest(linearDomain, w, "pipeline", linearDomain.check(w));
    expect(r.user).toContain("line 1 is the first wrong line");
    expect(r.user).toContain('The term that differs is "+ 7"');
    expect(r.user).toContain("4x = 2x + 19 - 7");
    expect(r.labels).not.toContain(CORRECT);
    expect(r.tag).toBe("d01/pipeline");
  });

  it("classifier-alone request has no checker facts and also allows 'correct'", () => {
    const r = buildRequest(linearDomain, bench.correct[0]!, "alone");
    expect(r.user).not.toContain("step checker");
    expect(r.labels).toContain(CORRECT);
  });

  it("request key depends on the prompt and model, not on the tag", () => {
    const w = byId("d01");
    const a = buildRequest(linearDomain, w, "pipeline", linearDomain.check(w));
    expect(requestKey({ ...a, tag: "other" })).toBe(requestKey(a));
    expect(requestKey(a, "another-model")).not.toBe(requestKey(a));
    expect(requestKey({ ...a, user: `${a.user}!` })).not.toBe(requestKey(a));
    expect(requestKey(a, MODEL, "low")).not.toBe(requestKey(a));
  });

  it("calls the pinned model with structured output and no sampling parameters", async () => {
    let sent: Record<string, unknown> = {};
    const stub = {
      messages: {
        parse: async (params: Record<string, unknown>) => {
          sent = params;
          return {
            stop_reason: "end_turn",
            content: [{ type: "thinking", thinking: "" }, { type: "text", text: "{}" }],
            parsed_output: { label: "transpose-sign", reason: "Line 1 keeps +7." },
          };
        },
      },
    } as unknown as MessagesClient;
    const w = byId("d01");
    const out = await liveClassifier(stub)(buildRequest(linearDomain, w, "pipeline", linearDomain.check(w)));
    expect(out.label).toBe("transpose-sign");
    expect(out.thought).toBe(true);
    expect(sent.model).toBe("claude-haiku-5-5");
    expect(MODEL).toBe("claude-haiku-5-5");
    expect(EFFORT).toBe("high"); // Haiku skips thinking at lower effort; every measured wrong label came from a call that did not think
    expect((sent.output_config as { effort: string; format: unknown }).effort).toBe(EFFORT);
    expect((sent.output_config as { format: unknown }).format).toBeTruthy();
    for (const k of ["temperature", "top_p", "top_k", "thinking"]) expect(sent).not.toHaveProperty(k);
  });

  it("surfaces a refusal or a truncated answer as an error, never a guessed label", async () => {
    const stubWith = (stop_reason: string) =>
      ({ messages: { parse: async () => ({ stop_reason, stop_details: null, content: [], parsed_output: null }) } }) as unknown as MessagesClient;
    const req = buildRequest(linearDomain, bench.correct[0]!, "alone");
    await expect(liveClassifier(stubWith("refusal"))(req)).rejects.toBeInstanceOf(ClassifierError);
    await expect(liveClassifier(stubWith("max_tokens"))(req)).rejects.toBeInstanceOf(ClassifierError);
  });

  it("replay never calls live: an unrecorded prompt or another model's recording is an error", async () => {
    const req = buildRequest(linearDomain, bench.correct[0]!, "alone");
    await expect(replayClassifier({ model: MODEL, entries: {} })(req)).rejects.toThrow(/no recording/);
    expect(() => replayClassifier({ model: "claude-opus-5-5", entries: {} })).toThrow(/re-record/);
  });
});

describe("Wilson 95% interval [C-CI95]", () => {
  it("matches reference values", () => {
    const close = (x: number, y: number) => expect(Math.abs(x - y)).toBeLessThan(5e-4);
    const a = wilson(8, 10);
    close(a.lo, 0.4902);
    close(a.hi, 0.9433);
    const b = wilson(0, 10);
    close(b.lo, 0);
    close(b.hi, 0.2775);
    const c = wilson(10, 10);
    close(c.lo, 0.7225);
    close(c.hi, 1);
  });
});

describe("confusion matrix [C-CONFUSION]", () => {
  it("counts true labels down and predicted labels across, adding unseen labels at the end", () => {
    const m = confusion(
      [
        { truth: "a", predicted: "a" },
        { truth: "a", predicted: "b" },
        { truth: "b", predicted: "b" },
        { truth: "b", predicted: "z" },
      ],
      ["a", "b"],
    );
    expect(m.labels).toEqual(["a", "b", "z"]);
    expect(m.counts).toEqual([
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ]);
  });
});

const oracle: Classifier = async (req) => {
  const id = req.tag!.split("/")[0]!;
  return { label: byId(id).label, reason: "oracle" };
};
const alwaysTranspose: Classifier = async () => ({ label: "transpose-sign", reason: "always" });

describe("eval harness [C-EVAL]", () => {
  it("scores top-1 accuracy per set through the full pipeline", async () => {
    const r = await runEval(linearDomain, { wrong: { heldout: bench.heldout, dev: bench.dev }, correct: bench.correct }, oracle, "oracle");
    expect(r.sets.heldout!.accuracy).toMatchObject({ k: 10, n: 10 });
    expect(r.sets.dev!.accuracy).toMatchObject({ k: 30, n: 30 });
    const bad = await runEval(linearDomain, { wrong: { heldout: bench.heldout }, correct: [] }, alwaysTranspose, "x");
    expect(bad.sets.heldout!.accuracy.k).toBe(bench.heldout.filter((i) => i.label === "transpose-sign").length);
    expect(reportMarkdown(bad)).toContain("Misses in heldout");
  });

  it("the committed report is exactly what the committed recording replays to", async () => {
    const recPath = new URL("data/eval/recording.json", root).pathname;
    const reportPath = new URL("data/eval/report.json", root).pathname;
    expect(existsSync(recPath) && existsSync(reportPath), "run npm run eval:record, then commit data/eval").toBe(true);
    const replayed = await runEval(
      linearDomain,
      loadEvalInput(root.pathname),
      replayClassifier(loadRecording(recPath)),
      MODEL,
    );
    expect(replayed).toEqual(JSON.parse(readFileSync(reportPath, "utf8")));
  });
});

describe("false-alarm rates [C-FALSEALARM]", () => {
  it("pipeline: the checker passes correct work, so a trigger-happy classifier is never asked", async () => {
    const r = await runEval(linearDomain, { wrong: {}, correct: bench.correct }, alwaysTranspose, "x");
    expect(r.falseAlarm.pipeline).toMatchObject({ k: 0, n: 10 });
    expect(r.falseAlarm.pipeline.items.every((i) => i.source === "checker")).toBe(true);
  });

  it("classifier alone: counts every correct working it labels as a mistake", async () => {
    const r = await runEval(linearDomain, { wrong: {}, correct: bench.correct }, alwaysTranspose, "x");
    expect(r.falseAlarm.classifierAlone).toMatchObject({ k: 10, n: 10 });
    const fair = await runEval(linearDomain, { wrong: {}, correct: bench.correct }, oracle, "x");
    expect(fair.falseAlarm.classifierAlone.k).toBe(0);
  });
});

describe("[T-EVAL] held-out v1", () => {
  it("[T-EVAL] [T-MISCOPY] 50 blind-written items: 44 wrong (3 no-match, 2 miscopied, 3 per other label) and 6 correct, all agreeing with the checker", () => {
    const v1 = loadHeldoutV1(new URL("data/benchmark/heldout-v1.json", root).pathname);
    expect(v1.taxonomyVersion).toBe("linear-misconceptions-1");
    expect([v1.wrong.length, v1.correct.length]).toEqual([44, 6]);
    expect(v1.wrong.filter((w) => w.label === "no-match")).toHaveLength(3);
    expect(v1.wrong.filter((w) => w.label === "miscopied").map((w) => w.id).sort()).toEqual(["v22", "v43"]);
    for (const w of v1.wrong) expect(linearDomain.check(w).firstWrongLine, w.id).not.toBeNull();
    for (const w of v1.correct) expect(linearDomain.check(w).correct, w.id).toBe(true);
  });
});
