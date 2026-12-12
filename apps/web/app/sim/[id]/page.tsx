import Link from "next/link";
import { notFound } from "next/navigation";
import { InkMath } from "../../../components/InkMath";
import { Notebook } from "../../../components/Notebook";
import { TypedMath } from "../../../components/TypedMath";
import { type WorkRow, Working } from "../../../components/Working";
import { splitAtEquals } from "../../../lib/split";
import { markWorking } from "../../../lib/marks";
import { opRow } from "../../../components/OpRow";
import { inferOpRows, parseEquation } from "@mf/engine";
import { simulatedWorking, simulatedWorkings } from "../../../lib/simulated";

export function generateStaticParams() {
  return simulatedWorkings().map((w) => ({ id: w.id }));
}

/**
 * What the simulated student sees at review: their own handwriting, graded in the boxes. The text/LaTeX the
 * checker graded from is internal (SPEC section 3) and is not shown here.
 */
// @spec S-INK
export default async function SimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const w = simulatedWorking(id);
  if (!w) notFound();
  const [pl, pr] = splitAtEquals(w.problem);
  const problem: WorkRow = { key: "p", lhs: <TypedMath text={pl} />, eq: "=", rhs: <TypedMath text={pr ?? ""} /> };
  // SPEC 2a (Grade 8): a simulated student writes each move on both sides as its own row. The benchmark keeps only
  // the equation lines (what the classifier eval reads), so the rows a correct move needs are inferred here.
  const rows: WorkRow[] = [];
  const texts: string[] = [];
  let above = { text: w.problem, seed: undefined as number | undefined };
  for (const [i, ln] of w.lines.entries()) {
    let inferred: string[] = [];
    try {
      inferred = inferOpRows(parseEquation(above.text), parseEquation(ln.text)) ?? [];
    } catch {
      inferred = [];
    }
    for (const [j, t] of inferred.entries()) {
      rows.push(opRow(`o${i}-${j}`, above.text, t, { above: above.seed, part: ln.seed + 11 + j * 5 }));
      texts.push(t);
    }
    const [l, r] = splitAtEquals(ln.text);
    rows.push({
      key: `l${i}`,
      lhs: <InkMath text={l} seed={ln.seed} />,
      eq: r === null ? null : <InkMath text="=" seed={ln.seed + 1} />,
      rhs: r === null ? null : <InkMath text={r} seed={ln.seed + 2} />,
    });
    texts.push(ln.text);
    if (r !== null) above = { text: ln.text, seed: ln.seed };
  }
  const marking = markWorking(w.problem, texts);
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
      rightLegend=""
      left={<Working problem={problem} rows={rows} marking={marking} />}
      right={null}
    />
  );
}
