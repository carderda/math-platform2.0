import Link from "next/link";
import { Notebook } from "../components/Notebook";

export default function Home() {
  return (
    <Notebook
      headLeft="[ MISCONCEPTION FINDER ]"
      headRight="[ LINEAR EQUATIONS ]"
      leftLegend="STUDENT"
      rightLegend="SIMULATED STUDENTS"
      left={
        <>
          <p className="prompt">Solve a problem yourself, one step per line. Nothing is marked until you submit.</p>
          <p className="note">Typed input only: no handwriting in test mode.</p>
          <Link className="btn primary push" href="/student" style={{ alignSelf: "flex-start", textDecoration: "none" }}>
            Test as student
          </Link>
        </>
      }
      right={
        <>
          <p className="prompt">50 simulated students: their handwriting, graded.</p>
          <p className="note">Handwriting is simulated from a glyph library; there is no handwriting recognition.</p>
          <Link className="btn push" href="/sim" style={{ alignSelf: "flex-start", textDecoration: "none" }}>
            Open the list
          </Link>
          {/* R-NAV: the teacher view was only reachable by typing its address */}
          <p className="prompt">The teacher&rsquo;s view of class 8B, live.</p>
          <p className="note">A simulated class of 24, plus any student tab opened from it.</p>
          <Link className="btn push" href="/teacher" style={{ alignSelf: "flex-start", textDecoration: "none" }}>
            Open the teacher view
          </Link>
        </>
      }
    />
  );
}
