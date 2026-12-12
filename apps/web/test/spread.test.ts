import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

describe("[S-SPREAD] the notebook's two pages", () => {
  it("[S-SPREAD] are the same width at every breakpoint", () => {
    const cols = [...css.matchAll(/\.pages\s*\{[^}]*grid-template-columns:\s*([^;]+);/g)].map((m) => m[1]!.trim());
    expect(cols.length).toBeGreaterThan(0);
    for (const c of cols) {
      const [left, , right] = c.split(/\s+(?![^(]*\))/);
      expect(left).toBe(right);
    }
  });
});
