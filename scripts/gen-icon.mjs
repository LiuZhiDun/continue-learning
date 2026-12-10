#!/usr/bin/env node
// 生成 icon.svg（唯一美术来源）：透明底 + 上升波浪 + 末端箭头，
// 笔迹从"日落 → 静夜 → 蓝调 → 日出"渐变。
// 改完参数后执行 `node scripts/gen-icon.mjs && node scripts/sync-icon.mjs`。
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const W = 32;
const STOPS = [
  ["0%", "#e9a86b"],   // 日落
  ["38%", "#3f4462"],  // 静夜
  ["68%", "#6f8fd4"],  // 蓝调
  ["100%", "#f6e9d3"], // 日出
];

function wavePoints() {
  const n = 260;
  const pts = [];
  const x0 = 4.2, x1 = 26.4;
  const y0 = 24.8, y1 = 9.4;
  for (let i = 0; i <= n; i += 1) {
    const k = i / n;
    const taper = Math.min(1, k / 0.12) * (1 - Math.pow(k, 7));
    const y = y0 + (y1 - y0) * k + 1.55 * Math.sin(2 * Math.PI * 2.6 * k + 0.3) * taper;
    pts.push([x0 + (x1 - x0) * k, y]);
  }
  return pts;
}

// 箭头与波纹同一笔：在终点沿切线画一个 V 形箭头，不另起填充三角形。
function arrow(p1, p2) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
  const L = Math.hypot(dx, dy); const ux = dx / L, uy = dy / L;
  const px = -uy, py = ux;
  const tip = [p2[0] + 1.6 * ux, p2[1] + 1.6 * uy];
  const legA = [tip[0] - 3.7 * ux + 2.6 * px, tip[1] - 3.7 * uy + 2.6 * py];
  const legB = [tip[0] - 3.7 * ux - 2.6 * px, tip[1] - 3.7 * uy - 2.6 * py];
  return `M${f(legA)} L${f(tip)} L${f(legB)}`;
}
const f = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

const pts = wavePoints();
const d = "M" + f(pts[0]) + pts.slice(1).map((p) => "L" + f(p)).join(" ");
const arrowD = arrow(pts[pts.length - 12], pts[pts.length - 1]);
const stops = STOPS.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" role="img" aria-label="持续学习 continue-learning">
  <defs>
    <linearGradient id="clfg" gradientUnits="userSpaceOnUse" x1="3" y1="26" x2="29" y2="8">
      ${stops}
    </linearGradient>
  </defs>
  <path d="${d}" fill="none" stroke="url(#clfg)" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${arrowD}" fill="none" stroke="url(#clfg)" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;
writeFileSync(join(ROOT, "icon.svg"), svg);
console.log("icon.svg 已生成（透明底 + 日落→静夜→蓝调→日出渐变）");
