import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkSolution, wrongTerm } from "@mf/engine";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("[R-README] README", () => {
  it("[R-README] covers the architecture, running it, and says the handwriting is simulated with no OCR", () => {
    const md = read("README.md");
    expect(md).toMatch(/Simulated handwriting, no OCR/);
    expect(md).toMatch(/## How it works/);
    expect(md).toMatch(/npm run web/);
  });
});

describe("[R-CI] CI workflow", () => {
  it("[R-CI] runs the tests, typecheck and spec check on pushes and pull requests", () => {
    const yml = read(".github/workflows/ci.yml");
    expect(yml).toMatch(/pull_request/);
    for (const step of ["npm ci", "npm test", "npm run typecheck", "npm run spec:check"]) expect(yml).toContain(`run: ${step}`);
  });
});

describe("[R-DEMO] demo script", () => {
  const md = read("docs/demo-script.md");
  it("[R-DEMO] its shots run 60 to 90 seconds", () => {
    const ends = [...md.matchAll(/\| \d+ \| [\d:]+–(\d+):(\d+) \|/g)].map(([, m, s]) => Number(m) * 60 + Number(s));
    expect(ends.length).toBeGreaterThan(5);
    expect(Math.max(...ends)).toBeGreaterThanOrEqual(60);
    expect(Math.max(...ends)).toBeLessThanOrEqual(90);
  });
  it("[R-DEMO] the line it types is marked wrong, with + 8x as the wrong term", () => {
    const p = "4x - 9 = 8x - 5", line = "4x + 8x - 9 = -5";
    expect(md).toContain(p);
    expect(md).toContain(line);
    expect(checkSolution(p, [line]).firstWrongLine).toBe(1);
    const t = wrongTerm(p, line)?.term;
    expect(t && line.slice(t.start, t.end)).toBe("+ 8x");
  });
});
