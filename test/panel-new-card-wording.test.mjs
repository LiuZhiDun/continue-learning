import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

function loadNewCardDisplay() {
  const start = src.indexOf("    function newCardCounts(");
  const end = src.indexOf("\n    function Hero(", start);
  assert.ok(start >= 0 && end > start, "找不到新卡额度/待学总数展示 helper newCardCounts");
  return new Function("t", `${src.slice(start, end)}\nreturn { newCardCounts, newCardHelp };`)((key) => key);
}

function screenBlock(startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  const end = src.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `找不到界面区块 ${startMarker} → ${endMarker}`);
  return src.slice(start, end);
}

test("回归 BUG-166：新卡统计同时显示今日可学额度和待学总数", () => {
  const { newCardCounts } = loadNewCardDisplay();
  const cases = [
    [{ newLearnable: 5, newAvailable: 10 }, undefined, { learnable: 5, available: 10, value: "5 / 10" }],
    [{ newLearnable: 10, newAvailable: 10 }, undefined, { learnable: 10, available: 10, value: "10 / 10" }],
    [{ newLearnable: 0, newAvailable: 10 }, undefined, { learnable: 0, available: 10, value: "0 / 10" }],
    [{ newLearnable: 0, newAvailable: 0 }, undefined, { learnable: 0, available: 0, value: "0 / 0" }],
    [undefined, undefined, { learnable: 0, available: 0, value: "0 / 0" }],
    [{ newAvailable: 10 }, 7, { learnable: 7, available: 10, value: "7 / 10" }],
  ];
  for (const [queue, fallbackLearnable, expected] of cases) {
    assert.deepEqual(newCardCounts(queue, fallbackLearnable), expected, `显示值错配：${JSON.stringify(queue)}`);
  }
});

test("回归 BUG-166：启动屏与今天屏不再把今日额度单独标成可学总数", () => {
  const start = screenBlock("    function ScreenStart(", "\n    function planTreeOf(");
  assert.match(start, /const newCardDisplay = newCardCounts\(data\.queue\);/, "启动屏应从队列取今日额度与待学总数");
  assert.ok(start.includes('[t("今日可学 / 待学总数"), newCardDisplay.value, true, newCardHelp()],'), "启动屏统计格应并排显示两数、允许长标签换行，并在 ? 图标里说明口径");
  assert.ok(!start.includes('t("新卡可学")'), "启动屏不再使用含混的旧标签");

  const today = screenBlock("        function ScreenToday(", "\n    function ScreenStart(");
  assert.match(today, /const newCardDisplay = newCardCounts\(data\.queue, plan\?\.newLearnable\);/);
  assert.match(today, /const newLearnable = newCardDisplay\.learnable;/);
  assert.match(today, /const newAvailable = newCardDisplay\.available;/);
  assert.ok(today.includes('t("{0} 张旧卡待复习；今日可学 {1} 张新内容，待学总数 {2} 张", [due.total, newLearnable, newAvailable])'), "有旧卡待复习时标题应同时写出今日额度和待学总数");
  assert.ok(today.includes('t("今日可学 {0} 张新内容，待学总数 {1} 张", [newLearnable, newAvailable])'), "只推荐新内容时标题也应同时写清两数");
  assert.ok(today.includes('h("div", { className: "cl-statwrap" }, h("b", null, newCardDisplay.value), h("span", null, t("今日可学 / 待学总数"), h("span", { className: "cl-help", title: newCardHelpText, "aria-label": newCardHelpText }, "?")))'), "今天屏统计格应展示两个数并在标签旁提供 ? 说明");
  assert.ok(!today.includes('t("新内容可学")'), "今天屏不再使用含混的旧标签");

  const guide = screenBlock("    function TodayFlowGuide(", "\n    function CardDetail(");
  assert.ok(guide.includes('t("先学一张新内容（今日可学 {0} / 待学总数 {1}）", [newLearnable, newAvailable])'), "新内容引导按钮的数字应与统计格同口径");
  assert.ok(guide.includes("disabled: newLearnable <= 0") && guide.includes("onClick: newLearnable > 0 ? () => onFill(newPrompt) : undefined"), "本次只改文案，不禁用条件或点击行为不变");
});

test("回归 BUG-166：今日可学与待学总数的中英文同步，旧文案移除", () => {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  const en = src.slice(start, end);
  const pairs = [
    ["今日可学 / 待学总数", "Available today / total waiting"],
    ["{0} 张旧卡待复习；今日可学 {1} 张新内容，待学总数 {2} 张", "{0} old cards due; {1} new items available today, {2} waiting in total"],
    ["今日可学 {0} 张新内容，待学总数 {1} 张", "{0} new items available today, {1} waiting in total"],
    ["先学一张新内容（今日可学 {0} / 待学总数 {1}）", "Learn a new item first ({0} available today / {1} waiting in total)"],
  ];
  for (const [zh, english] of pairs) {
    assert.ok(en.includes(`${JSON.stringify(zh)}: ${JSON.stringify(english)}`), `EN 缺少或错配: ${zh}`);
  }
  for (const old of [
    "新卡可学",
    "今天想学点新的也行，新卡可学在下面。",
    "新内容可学",
    "先学一张新内容（可学 {0} 张）",
    "{0} 张旧卡待复习，{1} 张新内容可学",
  ]) {
    assert.ok(!src.includes(old), `client.js 仍残留旧文案: ${old}`);
  }
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(host.includes("newAvailable: queue.new.available") && host.includes("newLearnable: queue.new.learnable"), "展示继续复用宿主已下发的两个字段，不新增接口");
});

test("回归 BUG-166 补充：两处新卡统计都用 ? 图标说明今日额度与待学总数", () => {
  const { newCardHelp } = loadNewCardDisplay();
  const help = newCardHelp();
  for (const phrase of ["今日可学", "每天新卡上限", "今天已开始学", "不超过待学总数", "待学总数", "当前工作区", "还没开始学", "每日总上限", "取三项中最小的一个", "每日总上限剩余", "想再确认后的再次回忆"]) {
    assert.ok(help.includes(phrase), `? 说明缺少口径：${phrase}`);
  }
  assert.ok(!help.includes("实际学习还受每日总上限影响") && !help.includes("当前项目"), "帮助不再保留已过期的每日总上限提示或旧项目语义");
  for (const phrase of ["Available today", "daily new-card limit", "already started today", "total waiting", "not started yet", "overall daily cap", "smallest of three limits", "another look after wanting to revisit"]) {
    assert.ok(src.includes(phrase), `英文 ? 说明缺少口径：${phrase}`);
  }

  const start = screenBlock("    function ScreenStart(", "\n    function planTreeOf(");
  assert.ok(start.includes('[t("今日可学 / 待学总数"), newCardDisplay.value, true, newCardHelp()],'), "启动屏第二格应把说明传给 Hero 的 ? 图标");
  const today = screenBlock("        function ScreenToday(", "\n    function ScreenStart(");
  assert.ok(today.includes("const newCardHelpText = newCardHelp();"), "今天屏第二格应取同一份说明");
  assert.ok(today.includes('h("span", { className: "cl-help", title: newCardHelpText, "aria-label": newCardHelpText }, "?")'), "今天屏第二格应在标签旁渲染可悬停的 ? 图标，并提供可访问名称");

  const hero = screenBlock("    function Hero({ kicker, title, sub, actions, stats, aside }) {", "\n    function TodayProgress({ plan }) {");
  assert.ok(hero.includes('help ? h("span", { className: "cl-help", title: help, "aria-label": help }, "?") : null'), "启动屏复用 Hero 既有第四项帮助通道");
  assert.match(src, /\.cl-statflat > div\.cl-statwrap span:not\(\.cl-help\) \{[^\n]*white-space: normal;/);
  assert.match(src, /\.cl-statflat \.cl-help \{ display: inline-flex; vertical-align: middle; \}/);
});
