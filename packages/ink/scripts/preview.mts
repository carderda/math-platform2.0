import { composeInk, inkToSvg } from "../src/index";
import { writeFileSync } from "node:fs";
const rows = ["3(x+4)=2x-5","3x+4=2x-5","3x+12=2x-5","x+12=-5","x=-17","2x-6=10","x=8","(x+1)/2=5"];
const size = 46; let y = 0; let body = ""; let W = 0;
rows.forEach((t, i) => {
  const l = composeInk(t, { size, seed: 10 + i, messiness: 0.6 });
  const svg = inkToSvg(l, i === 1 ? { highlight: { from: 3, to: 4, fill: "#fecaca" } } : {}).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  body += `<line x1="0" x2="520" y1="${y + 70}" y2="${y + 70}" stroke="#e5e7eb"/><g transform="translate(24 ${y + 4})">${svg}</g>`;
  y += 74; W = Math.max(W, l.width + 48);
});
writeFileSync("/tmp/ink-preview.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="${y + 8}" viewBox="0 0 520 ${y + 8}"><rect width="100%" height="100%" fill="#fbfaf6"/>${body}</svg>`);
