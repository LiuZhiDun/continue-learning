#!/usr/bin/env node
// 生成 icon.svg（唯一美术来源）：蓝调→日出渐变底 + 上升波浪 + 末端箭头。
// 改完参数后执行 `node scripts/gen-icon.mjs && node scripts/sync-icon.mjs`。
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const W = 32;

// 波浪：从左下到右上，振幅在末端渐隐，保证箭头方向干净。
function wavePoints() {
  const n = 260;
  const pts = [];
  const x0 = 4.1, x1 = 26.2;
  const y0 = 24.6, y1 = 9.6;
  for (let i = 0; i <= n; i += 1) {
    const k = i / n;
    const taper = Math.min(1, k / 0.15) * (1 - Math.pow(k, 6)); // 起点平顺、末端收直
    const y = y0 + (y1 - y0) * k + 1.35 * Math.sin(2 * Math.PI * 2.15 * k + 0.25) * taper;
    pts.push([x0 + (x1 - x0) * k, y]);
  }
  return pts;
}

function arrow(p1, p2) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
  const L = Math.hypot(dx, dy); const ux = dx / L, uy = dy / L;
  const px = -uy, py = ux;
  const apex = [p2[0] + 0.8 * ux, p2[1] + 0.8 * uy];
  const base = [apex[0] - 4.4 * ux, apex[1] - 4.4 * uy];
  const legA = [base[0] + 2.15 * px, base[1] + 2.15 * py];
  const legB = [base[0] - 2.15 * px, base[1] - 2.15 * py];
  return `M${f(apex)} L${f(legA)} L${f(legB)} Z`;
}
const f = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

const pts = wavePoints();
const d = "M" + f(pts[0]) + pts.slice(1).map((p) => "L" + f(p)).join(" ");
const arrowD = arrow(pts[pts.length - 12], pts[pts.length - 1]);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" role="img" aria-label="持续学习 continue-learning">
  <defs>
    <linearGradient id="clbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0b1324"/>
      <stop offset="55%" stop-color="#16233f"/>
      <stop offset="84%" stop-color="#3a3041"/>
      <stop offset="100%" stop-color="#7a4a33"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${W}" rx="0" fill="url(#clbg)"/>
  <path d="${d}" fill="none" stroke="#6fd6ab" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${arrowD}" fill="#fdf7ec" stroke="none"/>
</svg>
`;
writeFileSync(join(ROOT, "icon.svg"), svg);
console.log("icon.svg 已生成");
