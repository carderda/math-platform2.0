import { StudentFlow } from "../../components/StudentFlow";
import { problemForSeed } from "../../lib/problems";

export default async function StudentPage({ searchParams }: { searchParams: Promise<{ seed?: string; after?: string }> }) {
  const sp = await searchParams;
  const parsed = Number.parseInt(sp.seed ?? "", 10);
  const seed = Number.isFinite(parsed) ? parsed : Math.floor(Math.random() * 1_000_000);
  // key: a new seed starts a fresh flow
  // after: the misconception the student just fixed; the next problem is one where repeating it gives a wrong answer (S-NEXT)
  return <StudentFlow key={`${seed}:${sp.after ?? ""}`} problem={problemForSeed(seed, sp.after)} seed={seed} />;
}
