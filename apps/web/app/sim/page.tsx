import Link from "next/link";
import { Notebook } from "../../components/Notebook";
import { TypedMath } from "../../components/TypedMath";
import { simulatedWorkings } from "../../lib/simulated";

export default function SimList() {
  const all = simulatedWorkings();
  const half = Math.ceil(all.length / 2);
  const list = (ws: typeof all) => (
    <div className="list">
      {ws.map((w) => (
        <div className="row" key={w.id}>
          <span className="tag">{w.id}</span>
          <Link href={`/sim/${w.id}`}><TypedMath text={w.problem} /></Link>
          <span className="tag">{w.lines.length} lines</span>
        </div>
      ))}
    </div>
  );
  return (
    <Notebook
      headLeft={<Link href="/">[ SIMULATED STUDENTS ]</Link>}
      headRight={`[ ${all.length} WORKINGS ]`}
      leftLegend="1 – 25"
      rightLegend="26 – 50"
      left={list(all.slice(0, half))}
      right={list(all.slice(half))}
    />
  );
}
