/**
 * Classifier eval. Default: replays data/eval/recording.json (no API calls, no key needed) and writes
 * data/eval/report.md + report.json.
 *   --record     call the pinned model for any prompt not yet recorded, then save the recording
 *   --rerecord   call the model for every prompt again (after a prompt or model change)
 *   --sets=dev   score only these wrong-working sets (comma list of dev, heldout, heldout-v1); default all.
 *                Tune the prompt on dev; record heldout once the prompt is final.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MODEL, type Classifier, requestKey, liveClassifier, loadEvalInput, loadRecording, recordingClassifier, replayClassifier, reportMarkdown, runEval, saveRecording } from "../src";
import { linearDomain } from "../src/linear";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const recPath = `${root}data/eval/recording.json`;
const args = process.argv.slice(2);
const record = args.includes("--record") || args.includes("--rerecord");
const rerecord = args.includes("--rerecord");
const ALL = ["dev", "heldout", "heldout-v1"];
const sets = (args.find((a) => a.startsWith("--sets="))?.slice(7) ?? ALL.join(",")).split(",");

const input = loadEvalInput(root);

const rec = loadRecording(recPath);
const inner: Classifier = record ? recordingClassifier(rec, liveClassifier(), rerecord) : replayClassifier(rec);
const used = new Set<string>();
const classify: Classifier = (req) => {
  used.add(requestKey(req));
  return inner(req);
};

const wrong = Object.fromEntries(sets.map((s) => [s, input.wrong[s] ?? []]));
try {
  const report = await runEval(linearDomain, { wrong, correct: input.correct }, classify, MODEL);
  const full = ALL.every((s) => sets.includes(s));
  // A full run uses every prompt the eval needs; anything else in the recording is stale (old prompt, model or effort).
  if (record && full) for (const k of Object.keys(rec.entries)) if (!used.has(k)) delete rec.entries[k];
  const stem = full ? "report" : `report-${sets.join("-")}`;
  writeFileSync(`${root}data/eval/${stem}.json`, `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(`${root}data/eval/${stem}.md`, reportMarkdown(report));
  console.log(reportMarkdown(report).split("\n## ")[0]);
} finally {
  if (record) saveRecording(recPath, rec); // keep whatever was recorded, even if a later call failed
}
