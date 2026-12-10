import { StudentFlow } from "../../components/StudentFlow";
import { problemForSeed } from "../../lib/problems";

export default async function StudentPage({ searchParams }: { searchParams: Promise<{ seed?: string }> }) {
  const sp = await searchParams;
  const parsed = Number.parseInt(sp.seed ?? "", 10);
  const seed = Number.isFinite(parsed) ? parsed : Math.floor(Math.random() * 1_000_000);
  // key: a new seed starts a fresh flow
  return <StudentFlow key={seed} problem={problemForSeed(seed)} seed={seed} />;
}
