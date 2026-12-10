import type { ReactNode } from "react";
import { COIL_INNER } from "./coil-markup";

/** The K3 two-page spiral notebook: header bar, left and right pages, coil across the gutter. */
export function Notebook(props: { headLeft: ReactNode; headRight: ReactNode; leftLegend: string; rightLegend: string; left: ReactNode; right: ReactNode }) {
  return (
    <main className="screen">
      <div className="head">
        <span className="label">{props.headLeft}</span>
        <span className="label">{props.headRight}</span>
      </div>
      <div className="pages">
        <section className="page" aria-label={props.leftLegend.toLowerCase()}>
          <span className="legend">{props.leftLegend}</span>
          {props.left}
        </section>
        <div className="gutter" aria-hidden="true">
          {/* the coil repeats down the full height of the pages, clipped at the bottom */}
          <div className="coils">
            {[0, 1, 2].map((k) => (
              <svg key={k} className="coil" viewBox="0 0 80 530" dangerouslySetInnerHTML={{ __html: COIL_INNER }} />
            ))}
          </div>
        </div>
        <section className="page" aria-label={props.rightLegend ? props.rightLegend.toLowerCase() : "facing page"}>
          {props.rightLegend ? <span className="legend">{props.rightLegend}</span> : null}
          {props.right}
        </section>
      </div>
    </main>
  );
}
