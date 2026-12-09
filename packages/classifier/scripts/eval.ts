/**
 * Classifier eval. Default: replays data/eval/recording.json (no API calls, no key needed) and writes
 * data/eval/report.md + report.json.
 *   --record     call the pinned model for any prompt not yet recorded, then save the recording
 *   --rerecord   call the model for every prompt again (after a prompt or model change)
 *   --sets=dev   score only these wrong-working sets (comma list of dev, heldout); default both.
 *                Tune the prompt on dev; record heldout once the prompt is final.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MODEL, type Classifier, requestKey, liveClassifier, loadBenchmark, loadRecording, recordingClassifier, replayClassifier, reportMarkdown, runEval, saveRecording } from "../src";
import { linearDomain } from "../src/linear";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const recPath = `${root}data/eval/recording.json`;
const args = process.argv.slice(2);
const record = args.includes("--record") || args.includes("--rerecord");
const rerecord = args.includes("--rerecord");
const sets = (args.find((a) => a.startsWith("--sets="))?.slice(7) ?? "dev,heldout").split(",");

const bench = loadBenchmark(`${root}data/benchmark/benchmark.json`);
if (bench.taxonomyVersion !== linearDomain.taxonomyVersion) throw new Error("benchmark and domain taxonomy versions differ");

const rec = loadRecording(recPath);
const inner: Classifier = record ? recordingClassifier(rec, liveClassifier(), rerecord) : replayClassifier(rec);
const used = new Set<string>();
const classify: Classifier = (req) => {
  used.add(requestKey(req));
  return inner(req);
};

const wrong = Object.fromEntries(sets.map((s) => [s, s === "dev" ? bench.dev : s === "heldout" ? bench.heldout : []]));
try {
  const report = await runEval(linearDomain, { wrong, correct: bench.correct }, classify, MODEL);
  const full = sets.includes("dev") && sets.includes("heldout");
  // A full run uses every prompt the eval needs; anything else in the recording is stale (old prompt, model or effort).
  if (record && full) for (const k of Object.keys(rec.entries)) if (!used.has(k)) delete rec.entries[k];
  const stem = full ? "report" : `report-${sets.join("-")}`;
  writeFileSync(`${root}data/eval/${stem}.json`, `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(`${root}data/eval/${stem}.md`, reportMarkdown(report));
  console.log(reportMarkdown(report).split("\n## ")[0]);
} finally {
  if (record) saveRecording(recPath, rec); // keep whatever was recorded, even if a later call failed
}
