import { TeacherBoard } from "../../components/TeacherBoard";
import { letterParam } from "../../lib/problems";

export const metadata = { title: "Teacher · Misconception finder" };

export default async function TeacherPage({ searchParams }: { searchParams: Promise<{ class?: string; letter?: string }> }) {
  const sp = await searchParams;
  return <TeacherBoard classId={(sp.class ?? "8B").slice(0, 16)} letter={letterParam(sp.letter)} />;
}
