import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

test("v3 数据卡组件集中在 client.js，屏幕复用它（不做一次性涂色）", () => {
  for (const name of ["function Ring(", "function Tiles(", "function StackBar(", "function HBars("]) {
    assert.ok(src.includes(name), `缺少 ${name}`);
  }
  assert.match(src, /h\(StackBar, \{ items:/);
  assert.match(src, /h\(HBars, \{ items:/);
  // v4：今日屏改为 Apple 式克制层（hero + 四格数字 + 发丝线段落），不再用环形
  assert.match(src, /className: "cl-hero"/);
  assert.match(src, /className: "cl-statflat"/);
  assert.match(src, /className: "cl-sect"/);
});

test("v3 样式只用主题变量与 color-mix，不写死颜色", () => {
  const start = src.indexOf("v3 视觉：环形 / 指标块 / 堆叠条 / 健康横条");
  const end = src.indexOf("`;", start);
  const block = src.slice(start, end);
  assert.ok(block.length > 400, "v3 样式块缺失");
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/, "v3 样式里出现了写死颜色");
  assert.match(block, /var\(--cl-accent\)/);
  assert.match(block, /color-mix\(/);
});
test("导航最后一个 tab 收敛为「设置」（不再叫工作区设置）", () => {
  assert.match(src, /\["settings", "设置", "sliders"\]/);
  assert.doesNotMatch(src, /\["settings", "工作区设置"/);
});

test("数据可视化回归：今日屏保留环形进度与 7 天曲线", () => {
  assert.match(src, /function Spark\(/);
  assert.match(src, /h\(Spark, \{ days:/);
  assert.match(src, /h\(Ring, \{ value:/);
  assert.match(src, /className: "cl-spark"/);
});

test("hero 窄面板允许换行（环形不压标题）", () => {
  assert.match(src, /\.cl-hero-top \{[^}]*flex-wrap: wrap/);
});

test("数据可视化全覆盖：28 天热力、未来 7 天负载、今日曲线", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(host, /const history = \(\(\) => \{/);
  assert.match(host, /const future7 = \(\(\) => \{/);
  assert.match(src, /className: "cl-heat"/);
  assert.match(src, /data\.future7/);
  assert.match(src, /className: "cl-spark"/);
});

test("v5 全量改版：Hero 组件与各屏标题区统一", () => {
  assert.match(src, /function Hero\(\{ kicker, title, sub, actions, stats, aside \}\)/);
  assert.match(src, /h\(Hero, \{/);
  assert.match(src, /\.cl-sub \{/);
  assert.match(src, /className: "cl-statflat", style: \{ gridTemplateColumns: "repeat\(4, minmax\(0,1fr\)\)", marginTop: 10 \}/);
  assert.match(src, /Kicker\(\{ children: t\("工作区设置"\) \}\),/);
});

test("导航标签与设计稿一致：今天 / 知识库", () => {
  assert.match(src, /\["today", "今天", "sun"\]/);
  assert.match(src, /\["pages", "知识库", "book"\]/);
});

test("state 提供 28 天历史与未来 7 天负载（契约）", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(host, /for \(let i = 27; i >= 0; i -= 1\)/);
  assert.match(host, /for \(let i = 0; i < 7; i \+= 1\)/);
  assert.match(host, /history,\s*\n\s*future7,/);
});
