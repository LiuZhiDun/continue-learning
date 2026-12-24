import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

// 用客户端同形的占位符插值，验证纯展示 helper 的中文文案与分支。
function t(key, args = []) {
  return String(key).replace(/\{(\d+)\}/g, (_, index) => String(args[Number(index)] ?? ""));
}

function loadStartDueDisplay() {
  const start = src.indexOf("    function startDueDisplay(");
  const end = src.indexOf("\n    function ScreenStart(", start);
  assert.ok(start >= 0 && end > start, "找不到启动页逾期展示 helper startDueDisplay");
  return new Function("t", `${src.slice(start, end)}\nreturn startDueDisplay;`)(t);
}

test("启动页逾期展示：有逾期时保留总数、显示数量，并把含义放进帮助说明", () => {
  const startDueDisplay = loadStartDueDisplay();
  for (const [total, overdue] of [[15, 15], [20, 3]]) {
    const display = startDueDisplay({ total, overdue }, t);
    assert.equal(display.total, total);
    assert.equal(display.wrap, true);
    assert.equal(display.label, `该复习 · 其中 ${overdue} 张逾期`);
    assert.match(display.help, /按你设置的一天开始时间算/);
    assert.match(display.help, /排期早于今天/);
    assert.match(display.help, /还没回忆的旧卡/);
    assert.match(display.help, /只表示时间到了/);
    assert.doesNotMatch(display.help, /错题|答错|低分/);
    assert.match(display.help, /不用赶/);
  }
});

test("启动页逾期展示：无逾期或没有该复习卡时不给帮助图标", () => {
  const startDueDisplay = loadStartDueDisplay();
  for (const due of [{ total: 3, overdue: 0 }, { total: 0, overdue: 0 }, {}]) {
    const display = startDueDisplay(due, t);
    assert.equal(display.total, due.total ?? 0);
    assert.equal(display.wrap, false);
    assert.equal(display.label, "该复习");
    assert.equal(display.help, null);
  }
});

test("启动页逾期展示：说明通过 Hero 中可悬停的 ? 帮助图标呈现，不再单独占一行", () => {
  assert.match(src, /const dueDisplay = startDueDisplay\(data\.queue\?\.due, t\);/);
  const start = src.indexOf("    function ScreenStart(");
  const end = src.indexOf("\n    function Screen", start + 1);
  const screen = src.slice(start, end);
  assert.match(screen, /\[dueDisplay\.label, t\("\{0\} 张", \[dueDisplay\.total\]\), dueDisplay\.wrap, dueDisplay\.help\]/, "首格仍是去重旧卡数，但展示要带「张」");
  assert.ok(!screen.includes("cl-statnote") && !screen.includes("role: \"note\""), "说明不应再以可见正文行渲染");
  const heroStart = src.indexOf("    function Hero(");
  const heroEnd = src.indexOf("\n    function ", heroStart + 1);
  const hero = src.slice(heroStart, heroEnd);
  assert.match(hero, /stats\.map\(\(\[label, value, wrap, help\], index\) =>/);
  assert.ok(hero.includes('help ? h("span", { className: "cl-help", title: help, "aria-label": help }, "?") : null'), "Hero 的第四项要在标签后渲染 ? 图标，title 与 aria-label 均为帮助说明");
  assert.ok(!src.includes("cl-statnote"), "不再保留旧的行内说明样式");
});

test("启动页逾期展示：长标签允许换行，避免窄屏裁掉逾期数量", () => {
  const heroStart = src.indexOf("    function Hero(");
  const heroEnd = src.indexOf("\n    function ", heroStart + 1);
  const hero = src.slice(heroStart, heroEnd);
  assert.ok(hero.includes('h("span", null, label, help ? h("span", { className: "cl-help", title: help, "aria-label": help }, "?") : null)'), "帮助图标应跟在标签文字后面，并只在有 help 时出现");
  assert.match(src, /\.cl-statflat span:not\(\.cl-help\) \{[^\n]*white-space: nowrap;/);
  const start = src.indexOf(".cl-statflat > div.cl-statwrap span:not(.cl-help) {");
  assert.ok(start >= 0, "首格缺少可换行的局部样式");
  assert.ok(start > src.indexOf(".cl-statflat span:not(.cl-help) {"), "可换行样式必须位于基础省略规则之后");
  const rule = src.slice(start, src.indexOf("}", start));
  for (const declaration of ["white-space: normal", "overflow: visible", "text-overflow: clip", "overflow-wrap: anywhere"]) {
    assert.ok(rule.includes(declaration), `首格样式缺少 ${declaration}`);
  }
  assert.match(src, /\.cl-statflat \.cl-help \{ display: inline-flex; vertical-align: middle; \}/, "帮助图标要贴着标签文字，不能继承块级布局掉到下一行");
});

test("启动页逾期展示：中英文词条同步", () => {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  const en = src.slice(start, end);
  assert.ok(en.includes('"该复习 · 其中 {0} 张逾期": "{0} of these to review are overdue"'));
  assert.ok(en.includes('"逾期：按你设置的一天开始时间算，复习排期早于今天、还没回忆的旧卡；只表示时间到了，不用赶。": "Overdue: this card was scheduled before today (counted from your configured day-start time) and is still waiting for a recall. It is only about timing — no need to rush."'));
});
