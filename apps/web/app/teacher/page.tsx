import { TeacherBoard } from "../../components/TeacherBoard";

export const metadata = { title: "Teacher · Misconception finder" };

export default async function TeacherPage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const sp = await searchParams;
  return <TeacherBoard classId={(sp.class ?? "8B").slice(0, 16)} />;
}
