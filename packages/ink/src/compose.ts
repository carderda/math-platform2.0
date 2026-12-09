import glyphData from "./glyphs.json" with { type: "json" };
import { makeRng } from "@mf/engine";

/** key -> capture passes -> strokes -> flat [x,y,...] in a 150x150 box (y down). */
type GlyphSet = Record<string, number[][][]>;
const GLYPHS = glyphData as unknown as GlyphSet;

export type Pt = [number, number];
export interface InkLine {
  /** polylines in px, origin top-left, y down */
  strokes: Pt[][];
  width: number;
  height: number;
  /** per input character, the x-range it occupies, so callers can highlight one term */
  spans: { ch: string; i: number; x0: number; x1: number }[];
}
export interface ComposeOpts {
  /** digit height in px */
  size?: number;
  /** 0 = rigid, 1 = very messy */
  messiness?: number;
  seed?: number;
}

const ALIASES: Record<string, string> = {
  "−": "-", "–": "-", "×": "*", "·": "*", "÷": ":", "[": "(", "]": ")",
  "X": "x", "−x": "-x",
};
const DIGIT_H = 100;

function keyFor(ch: string): string | null {
  const k = ALIASES[ch] ?? ch;
  return GLYPHS[k] ? k : null;
}

interface Box { x0: number; x1: number; y0: number; y1: number }
function bbox(strokes: number[][]): Box {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const s of strokes) for (let i = 0; i < s.length; i += 2) {
    b.x0 = Math.min(b.x0, s[i]!); b.x1 = Math.max(b.x1, s[i]!);
    b.y0 = Math.min(b.y0, s[i + 1]!); b.y1 = Math.max(b.y1, s[i + 1]!);
  }
  return b;
}

/**
 * Captured glyphs vary in size between passes, so each is normalised into a shared frame:
 * digit height 100, baseline y=100, math axis y=52. fit = how to size it, at = where to put it.
 */
type Fit = { h: number } | { max: number };
type At = { bottom: number } | { mid: number };
const DIGIT: [Fit, At] = [{ h: 100 }, { bottom: 100 }];
const FRAME: Record<string, [Fit, At]> = {
  x: [{ h: 60 }, { bottom: 100 }],
  "(": [{ h: 118 }, { bottom: 108 }], ")": [{ h: 118 }, { bottom: 108 }],
  "/": [{ h: 108 }, { bottom: 104 }],
  "+": [{ max: 54 }, { mid: 52 }], "-": [{ max: 46 }, { mid: 52 }], "=": [{ max: 58 }, { mid: 52 }],
  "*": [{ max: 15 }, { mid: 52 }], ":": [{ h: 46 }, { mid: 52 }], ".": [{ max: 8 }, { mid: 96 }],
};
const SPACED = new Set(["+", "-", "=", "*", ":"]); // operators get breathing room
const MAX_SC = 1.6;

/** Compose a typed line into handwriting by replaying Carson's captured glyphs with jitter. */
export function composeInk(text: string, opts: ComposeOpts = {}): InkLine {
  const size = opts.size ?? 44;
  const m = opts.messiness ?? 0.5;
  const r = makeRng(opts.seed ?? 1);
  const rng = () => r.next();
  const rand = (a: number, b: number) => a + (b - a) * rng();
  const s0 = size / DIGIT_H;

  const strokes: Pt[][] = [];
  const spans: InkLine["spans"] = [];
  let cursor = 0;
  const slope = rand(-0.012, 0.012) * m; // the line drifts a little
  let prevSpaced = false;

  [...text].forEach((ch, i) => {
    if (ch === " ") { cursor += 10 * s0; return; }
    const k = keyFor(ch);
    if (!k) return; // unknown glyph: skip; the typed text stays the source of truth
    const passes = GLYPHS[k]!;
    const g = passes[Math.floor(rng() * passes.length)]!;
    const b = bbox(g);
    const [fit, at] = FRAME[k] ?? DIGIT;
    const bw = Math.max(b.x1 - b.x0, 1), bh = Math.max(b.y1 - b.y0, 1);
    let sc = "h" in fit ? fit.h / bh : fit.max / Math.max(bw, bh);
    sc = Math.min(sc, MAX_SC);
    sc *= rand(1 - 0.07 * m, 1 + 0.07 * m) * s0;
    const w = Math.max(bw * sc, 10 * s0);
    const spaced = SPACED.has(k);
    cursor += (spaced || prevSpaced ? 11 : 6) * s0 * rand(0.8, 1.3) * (cursor === 0 ? 0 : 1);
    const left = cursor;
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    const outCy = ("bottom" in at ? at.bottom - bh * (sc / s0) / 2 : at.mid) * s0;
    const rot = rand(-0.05, 0.05) * m;
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const dy = rand(-3, 3) * m * s0;
    for (const raw of g) {
      const pts: Pt[] = [];
      for (let j = 0; j < raw.length; j += 2) {
        const px = (raw[j]! - cx) * sc, py = (raw[j + 1]! - cy) * sc;
        const X = left + w / 2 + px * cos - py * sin;
        pts.push([X, outCy + dy + px * sin + py * cos + slope * X]);
      }
      strokes.push(pts);
    }
    spans.push({ ch, i, x0: left, x1: left + w });
    cursor = left + w;
    prevSpaced = spaced;
  });

  if (!strokes.length) return { strokes, width: 0, height: size, spans };
  let minY = Infinity, maxY = -Infinity, minX = Infinity;
  for (const s of strokes) for (const [x, y] of s) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); minX = Math.min(minX, x); }
  const pad = 6;
  const ox = pad - Math.min(0, minX), oy = pad - minY;
  for (const s of strokes) for (const p of s) { p[0] += ox; p[1] += oy; }
  for (const sp of spans) { sp.x0 += ox; sp.x1 += ox; }
  return { strokes, width: cursor + ox + pad, height: maxY - minY + pad * 2, spans };
}

/** Smooth a polyline into an SVG path (Catmull-Rom -> cubic Bezier). A single point becomes a dot. */
export function strokePath(pts: Pt[]): string {
  const f = (n: number) => n.toFixed(1);
  if (pts.length === 1) { const [x, y] = pts[0]!; return `M${f(x)} ${f(y)}l0.1 0.1`; }
  let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[i + 2] ?? p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

export interface SvgOpts { stroke?: string; strokeWidth?: number; highlight?: { from: number; to: number; fill: string } }

/** Render an InkLine as a standalone SVG string. highlight is a [from,to) range of input-character indices. */
export function inkToSvg(line: InkLine, o: SvgOpts = {}): string {
  const sw = o.strokeWidth ?? 2.6;
  const paths = line.strokes.map((s) => `<path d="${strokePath(s)}"/>`).join("");
  let hl = "";
  if (o.highlight) {
    const sel = line.spans.filter((s) => s.i >= o.highlight!.from && s.i < o.highlight!.to);
    if (sel.length) {
      const x0 = Math.min(...sel.map((s) => s.x0)) - 4, x1 = Math.max(...sel.map((s) => s.x1)) + 4;
      hl = `<rect x="${x0.toFixed(1)}" y="0" width="${(x1 - x0).toFixed(1)}" height="${line.height.toFixed(1)}" rx="6" fill="${o.highlight.fill}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${line.width.toFixed(0)} ${line.height.toFixed(0)}" width="${line.width.toFixed(0)}" height="${line.height.toFixed(0)}">${hl}<g fill="none" stroke="${o.stroke ?? "#14181f"}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
}
