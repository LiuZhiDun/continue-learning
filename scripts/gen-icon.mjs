#!/usr/bin/env node
// 生成 icon.svg（唯一美术来源）：摊开的书 + 从书脊向上生长的一道波浪箭头。
// 线稿风格，单色 #35c56b（插件市场/桌面用）；client.js 里由 scripts/sync-icon.mjs 转成
// currentColor 的内联 <Mark>，好跟随开关状态变色。
// 改完执行 `node scripts/gen-icon.mjs && node scripts/sync-icon.mjs`。
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ACCENT = "#35c56b";

// A · 摊开书 + 居中生长箭头（16 网格）
const PATHS = [
  // 左页与右页
  "M8 8.7C7.3 8.2 6.3 7.9 5 7.9H2.4v5.9H5c1.3 0 2.3.3 3 .8",
  "M8 8.7c.7-.5 1.7-.8 3-.8h2.6v5.9H11c-1.3 0-2.3.3-3 .8",
  // 书脊
  "M8 8.7v5.9",
  // 向上抛起的波浪箭头
  "M10 7.4c-1-.8-1-1.8 0-2.6 1-.8 1-1.8 0-2.6",
  "M8.5 4.4L10 2.9l1.5 1.5",
];

const pathEls = PATHS
  .map((d) => `  <path d="${d}" fill="none" stroke="${ACCENT}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>`)
  .join("\n");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" role="img" aria-label="持续学习 continue-learning">
${pathEls}
</svg>
`;
writeFileSync(join(ROOT, "icon.svg"), svg);
console.log("icon.svg 已生成（书 + 向上波浪箭头，单色）");