import Link from "next/link";
import { notFound } from "next/navigation";
import { InkMath } from "../../../components/InkMath";
import { Notebook } from "../../../components/Notebook";
import { TypedMath } from "../../../components/TypedMath";
import { type WorkRow, Working } from "../../../components/Working";
import { splitAtEquals } from "../../../lib/split";
import { markWorking } from "../../../lib/marks";
import { simulatedWorking, simulatedWorkings } from "../../../lib/simulated";

export function generateStaticParams() {
  return simulatedWorkings().map((w) => ({ id: w.id }));
}

/** A simulated student's handwritten working (ink), its transcription, and the marks after submit. */
// @spec S-INK
export default async function SimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const w = simulatedWorking(id);
  if (!w) notFound();
  const [pl, pr] = splitAtEquals(w.problem);
  const problem: WorkRow = { key: "p", lhs: <TypedMath text={pl} />, eq: "=", rhs: <TypedMath text={pr ?? ""} /> };
  const rows: WorkRow[] = w.lines.map((ln, i) => {
    const [l, r] = splitAtEquals(ln.text);
    return {
      key: `l${i}`,
      lhs: <InkMath text={l} seed={ln.seed} />,
      eq: r === null ? null : <InkMath text="=" seed={ln.seed + 1} />,
      rhs: r === null ? null : <InkMath text={r} seed={ln.seed + 2} />,
    };
  });
  const marking = markWorking(w.problem, w.lines.map((l) => l.text));
  const all = simulatedWorkings();
  const i = all.findIndex((x) => x.id === w.id);
  const prev = all[i - 1], next = all[i + 1];
  return (
    <Notebook
      headLeft={<Link href="/sim">[ SIMULATED STUDENT {w.id.toUpperCase()} ]</Link>}
      headRight={
        <>
          {prev ? <Link href={`/sim/${prev.id}`}>[ ← {prev.id} ]</Link> : null} {next ? <Link href={`/sim/${next.id}`}>[ {next.id} → ]</Link> : null}
        </>
      }
      leftLegend="THEIR WORKING"
      rightLegend="TRANSCRIPTION"
      left={<Working problem={problem} rows={rows} marking={marking} />}
      right={
        <>
          <ol className="trans">
            {w.lines.map((l, n) => (
              <li key={n}>
                <span className="k">LINE {n + 1}</span>
                <span><TypedMath text={l.text} /></span>
                <span className="k">LATEX</span>
                <code>{l.latex}</code>
              </li>
            ))}
          </ol>
          <p className="note push">Handwriting is simulated from Carson&apos;s glyph library. Transcription is the stored text, not recognised.</p>
        </>
      }
    />
  );
}
