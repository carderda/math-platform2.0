import { ClassStudent } from "../../components/ClassStudent";
import { StudentFlow } from "../../components/StudentFlow";
import { SystemFlow } from "../../components/SystemFlow";
import { inLetter, isSystems, letterParam, problemForSeed } from "../../lib/problems";
import { makePair } from "@mf/engine";
import { makeWorksheet } from "../../lib/sim-class";

export default async function StudentPage({ searchParams }: { searchParams: Promise<{ seed?: string; after?: string; class?: string; name?: string; letter?: string; type?: string }> }) {
  const sp = await searchParams;
  const letter = letterParam(sp.letter);
  // ?class=8B: join the teacher's class and work through its worksheet (T-CLASS, T-SYNC).
  if (sp.class) {
    const classId = sp.class.slice(0, 16);
    return <ClassStudent classId={classId} problems={makeWorksheet(undefined, letter).problems} name={sp.name?.slice(0, 20)} />;
  }
  const parsed = Number.parseInt(sp.seed ?? "", 10);
  const seed = Number.isFinite(parsed) ? parsed : Math.floor(Math.random() * 1_000_000);
  // ?type=systems: two equations (M11)
  if (isSystems(sp.type)) return <SystemFlow key={`systems:${seed}`} pair={makePair(seed).pair} seed={seed} />;
  // key: a new seed starts a fresh flow
  // after: the misconception the student just fixed; the next problem is one where repeating it gives a wrong answer (S-NEXT)
  return <StudentFlow key={`${seed}:${sp.after ?? ""}:${letter}`} problem={inLetter(problemForSeed(seed, sp.after), letter)} seed={seed} />;
}
