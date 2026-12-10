import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Working } from "../components/Working";
import { markWorking } from "../lib/marks";

const P = "4x + 7 = 2x + 19";
const lines = ["4x - 2x = 19 - 7", "2x = 26", "x = 13"];
const row = (t: string, i: number) => ({ key: String(i), lhs: t, eq: "=", rhs: "" });
const render = (marking: ReturnType<typeof markWorking> | null) =>
  renderToStaticMarkup(<Working problem={row(P, -1)} rows={lines.map(row)} marking={marking} />);

describe("[S-WORK] no marking before submit", () => {
  it("[S-WORK] unsubmitted lines have no box, colour or mark", () => {
    const html = render(null);
    expect(html).not.toMatch(/class="mark"|boxed|unreadable/);
    expect(html.match(/data-mark="none"/g)).toHaveLength(3);
  });
});

describe("[S-SUBMIT] after submit", () => {
  it("[S-SUBMIT] every working line is boxed with its mark; the problem line stays unboxed", () => {
    const html = render(markWorking(P, lines));
    expect(html.match(/eqn boxed/g)).toHaveLength(3);
    expect(html).toContain('data-mark="correct"');
    expect(html).toContain('data-mark="mistake"');
    expect(html).toContain('data-mark="follow"');
    expect(html).toMatch(/class="eqn given" data-line="0"/);
    expect(html).not.toMatch(/data-line="0"[^>]*data-mark/);
  });
});
