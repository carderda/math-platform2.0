/**
 * Spec progress board. Reads the ID table in docs/SPEC.md, runs the tests, and reports per ID:
 *   done        a test tagged [ID] exists and all tagged tests pass
 *   building    code cites `@spec ID` (or a tagged test fails) but nothing passes yet
 *   not started nothing cites it
 * Also lists IDs cited in code or tests that are not in the spec ("unspecced").
 * Writes docs/spec-status.json and docs/spec-board.html (generated, do not edit).
 * `--check` exits 1 on unspecced IDs or failing tagged tests (for CI).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

type State = "done" | "building" | "not started";
interface Item { id: string; milestone: string; text: string; state: State; tests: number; failing: number; files: string[] }

const root = process.cwd();
const ID = /\b[A-Z]{1,3}-[A-Z0-9]{2,12}\b/;

function specItems(): Omit<Item, "state" | "tests" | "failing" | "files">[] {
  const rows = readFileSync(join(root, "docs/SPEC.md"), "utf8").split("\n").filter((l) => /^\|\s*[A-Z]{1,3}-[A-Z0-9]+\s*\|/.test(l));
  return rows.map((l) => { const cells = l.split("|").map((c) => c.trim()).slice(1, -1); const [id, m, ...t] = cells; return { id: id!, milestone: m!, text: t.join(" | ") }; });
}

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    if (f === "node_modules" || f.startsWith(".")) continue;
    const p = join(dir, f);
    statSync(p).isDirectory() ? walk(p, out) : /\.(ts|tsx)$/.test(f) && out.push(p);
  }
  return out;
}

const items = specItems();
const known = new Set(items.map((i) => i.id));

// 1. tagged tests, from a real vitest run
const run = spawnSync("npx", ["vitest", "run", "--reporter=json"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const jsonStart = run.stdout.indexOf("{");
const report = JSON.parse(run.stdout.slice(jsonStart)) as { testResults: { name: string; assertionResults: { fullName: string; status: string }[] }[] };
const testStat = new Map<string, { pass: number; fail: number; files: Set<string> }>();
for (const tr of report.testResults) for (const a of tr.assertionResults) {
  for (const m of a.fullName.matchAll(/\[([A-Z]{1,3}-[A-Z0-9]{2,12})\]/g)) {
    const s = testStat.get(m[1]!) ?? { pass: 0, fail: 0, files: new Set() };
    a.status === "passed" ? s.pass++ : s.fail++;
    s.files.add(tr.name.replace(root + "/", ""));
    testStat.set(m[1]!, s);
  }
}

// 2. code citing `@spec ID`
const cited = new Map<string, Set<string>>();
for (const f of walk(join(root, "packages")).filter((p) => !/\/test\//.test(p))) {
  for (const m of readFileSync(f, "utf8").matchAll(/@spec\s+([A-Z]{1,3}-[A-Z0-9]{2,12})/g)) {
    (cited.get(m[1]!) ?? cited.set(m[1]!, new Set()).get(m[1]!)!).add(f.replace(root + "/", ""));
  }
}

const out: Item[] = items.map((i) => {
  const t = testStat.get(i.id);
  const c = cited.get(i.id);
  const state: State = t && t.pass > 0 && t.fail === 0 ? "done" : t || c ? "building" : "not started";
  return { ...i, state, tests: t ? t.pass + t.fail : 0, failing: t?.fail ?? 0, files: [...(t?.files ?? []), ...(c ?? [])] };
});
const unspecced = [...new Set([...testStat.keys(), ...cited.keys()])].filter((id) => !known.has(id));

// 3. outputs
const milestones = [...new Set(out.map((i) => i.milestone))];
const summary = milestones.map((m) => { const xs = out.filter((i) => i.milestone === m); return { milestone: m, done: xs.filter((i) => i.state === "done").length, total: xs.length }; });
writeFileSync(join(root, "docs/spec-status.json"), JSON.stringify({ summary, items: out, unspecced }, null, 2) + "\n");

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
const label: Record<string, string> = { M1: "Engine", M2: "Classifier and eval", M3: "Student view", M4: "Teacher view", M5: "README, CI, demo", M6: "Second domain (optional)", M7: "Step grader", M8: "Taxonomy v1" };
const tot = out.length, dn = out.filter((i) => i.state === "done").length;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Spec board</title>
<meta name="claude:search" content="Progress board for a software spec. Shows milestone progress bars and a checklist of spec items marked done, building or not started, generated from the spec file and the test run.">
<style>
:root{--ink:#14181f;--mute:#5b6472;--line:#e5e7eb;--bg:#fbfaf6;--ok:#15803d;--okbg:#dcfce7;--wip:#a16207;--wipbg:#fef3c7;--no:#5b6472;--nobg:#eef0f3;--bad:#b42318;--badbg:#fee4e2}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:860px;margin:0 auto;padding:28px 20px 48px}h1{font-size:22px;margin:0 0 4px}.sub{color:var(--mute);margin:0 0 24px}
.m{border:1px solid var(--line);border-radius:12px;background:#fff;padding:14px 16px;margin:0 0 14px}
.mh{display:flex;justify-content:space-between;font-weight:600}.mh span:last-child{font-variant-numeric:tabular-nums}
.bar{height:6px;border-radius:3px;background:var(--nobg);margin:8px 0 12px;overflow:hidden}.bar i{display:block;height:100%;background:var(--ok)}
.r{display:flex;gap:10px;align-items:baseline;padding:5px 0;border-top:1px solid var(--line)}.r:first-of-type{border-top:0}
code{font:12px ui-monospace,monospace;padding:2px 6px;border-radius:4px;white-space:nowrap}.r code{min-width:104px;text-align:center}
.done{background:var(--okbg);color:var(--ok)}.building{background:var(--wipbg);color:var(--wip)}.not-started{background:var(--nobg);color:var(--no)}.unspecced{background:var(--badbg);color:var(--bad)}
.t{flex:1}.st{font-size:12px;color:var(--mute);min-width:78px;text-align:right}.legend{font-size:13px;color:var(--mute);margin-top:18px}
</style></head><body><main>
<h1>Spec board</h1><p class="sub">${dn} of ${tot} spec items done. Generated by <code>npm run spec:status</code> from docs/SPEC.md and the test run. Do not edit by hand.</p>
${milestones.map((m) => { const xs = out.filter((i) => i.milestone === m); const d = xs.filter((i) => i.state === "done").length;
  return `<section class="m"><div class="mh"><span>${m} ${esc(label[m] ?? "")}</span><span>${d}/${xs.length}</span></div><div class="bar"><i style="width:${Math.round((100 * d) / xs.length)}%"></i></div>
${xs.map((i) => `<div class="r"><code class="${i.state.replace(" ", "-")}">${i.id}</code><span class="t">${esc(i.text)}</span><span class="st">${i.state}${i.failing ? ` (${i.failing} failing)` : ""}</span></div>`).join("\n")}</section>`; }).join("\n")}
${unspecced.length ? `<section class="m"><div class="mh"><span>Unspecced</span><span>${unspecced.length}</span></div><p class="sub">Cited in code or tests but missing from SPEC.md. Add a row or remove the tag.</p>${unspecced.map((id) => `<code class="unspecced">${id}</code> `).join("")}</section>` : ""}
<p class="legend">done: a test tagged [ID] passes. building: code cites @spec ID or a tagged test fails. not started: nothing cites it.</p>
</main></body></html>`;
writeFileSync(join(root, "docs/spec-board.html"), html);

console.log(summary.map((s) => `${s.milestone}  ${s.done}/${s.total}`).join("   ") + `   total ${dn}/${tot}`);
if (unspecced.length) console.log("UNSPECCED: " + unspecced.join(", "));
const failing = out.filter((i) => i.failing);
if (failing.length) console.log("FAILING: " + failing.map((i) => i.id).join(", "));
if (process.argv.includes("--check") && (unspecced.length || failing.length)) process.exit(1);
