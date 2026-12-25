import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { formatReviewReceipt, queueSummary } from "../src/core/tool-view.mjs";
import { reviewStatus } from "../src/core/queue.mjs";
import { buildToday } from "../src/core/today.mjs";
import { tempStore } from "./helpers.mjs";

const NOW = new Date("2026-12-24T09:00:00+08:00");
const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");

test("D01：回执同时给出今日复习次数与去重卡数，不再把次数写成张", async () => {
  const { store } = await tempStore();
  store.config = { ...store.config, dailyCap: 10, dayStartHour: 0 };
  const at = NOW.toISOString();
  for (const [id, cardId, project] of [
    ["r1", "a", "p1"],
    ["r2", "a", "p1"],
    ["r3", "b", "p1"],
    ["r4", "c", "p2"],
  ]) {
    store.appendReview({ id, cardId, project, reviewedAt: at, rating: 3 });
  }
  const project = reviewStatus(store, { project: "p1", now: NOW });
  assert.equal(project.todayDone, 4, "单工作区中旧标签 p1/p2 的 4 次回忆都计入今日");
  assert.equal(project.reviewedToday, undefined, "reviewStatus 的旧字段保持不变");
  assert.equal(project.reviewedCardsToday, 3, "a、b、c 三张去重卡都计入工作区");
  const other = reviewStatus(store, { project: "p2", now: NOW });
  assert.equal(other.todayDone, 4, "显式旧标签 p2 也读取全工作区事件");
  assert.equal(other.reviewedCardsToday, 3, "显式旧标签不改变去重卡口径");

  for (const [id, cardId] of [["r5", undefined], ["r6", null], ["r7", ""], ["r8", "   "]]) {
    store.appendReview({ id, cardId, project: "p1", reviewedAt: at, rating: 3 });
  }
  const malformed = reviewStatus(store, { project: "p1", now: NOW });
  const malformedToday = buildToday(store, { project: "p1", now: NOW });
  assert.equal(malformed.todayDone, 8, "缺卡 id 的原始日志仍计次数，共 8 次回忆事件");
  assert.equal(malformedToday.reviewedToday, 8);
  assert.equal(malformed.reviewedCardsToday, 3, "cl_review_queue 只数三张有效去重卡");
  assert.equal(malformedToday.reviewedCardsToday, 3, "cl_today 用同一个去重定义，不把无主日志当卡");

  const { store: emptyStore } = await tempStore();
  emptyStore.config = { ...emptyStore.config, dailyCap: 10, dayStartHour: 0 };
  for (const [id, cardId] of [["m1", undefined], ["m2", null], ["m3", ""]]) {
    emptyStore.appendReview({ id, cardId, project: "p1", reviewedAt: at, rating: 3 });
  }
  assert.equal(reviewStatus(emptyStore, { project: "p1", now: NOW }).reviewedCardsToday, 0);
  assert.equal(buildToday(emptyStore, { project: "p1", now: NOW }).reviewedCardsToday, 0, "只有无主日志时两张回执都报 0 张有效卡");

  const flat = queueSummary({ todayDone: 3, reviewedCardsToday: 2 });
  assert.equal(flat.reviewedToday, 3);
  assert.equal(flat.reviewedCardsToday, 2);
  const nested = queueSummary({ today: { reviewedToday: 3, reviewedCardsToday: 2 } });
  assert.equal(nested.reviewedToday, 3);
  assert.equal(nested.reviewedCardsToday, 2);
  assert.equal(formatReviewReceipt(flat), "今天已复习 3 次（去重 2 张卡）");
  assert.equal(formatReviewReceipt({ reviewedToday: 0, reviewedCardsToday: 0 }), "今天已复习 0 次（去重 0 张卡）");
  assert.equal(formatReviewReceipt({ reviewedToday: 3 }), "今天已复习 3 次", "没有去重字段的旧回执不编造张数");
  assert.ok(host.includes("formatReviewReceipt(summary)"), "工具渲染必须走同一回执 helper");
  assert.ok(!host.includes("今天已复习 ${summary.reviewedToday} 张"), "旧「次数当张数」回执不能残留");
});

test("D01：随记退休后今日进展保留新建卡、今天已回忆、新建知识页（去重张数、次数、页数）", () => {
  const t = (key, args = []) => key.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));
  const h = (tag, props, ...children) => ({ tag, props: props ?? {}, children });
  const start = client.indexOf("function TodayProgress(");
  const end = client.indexOf("const FLOW_STEPS", start);
  assert.ok(start >= 0 && end > start, "TodayProgress 抽取边界缺失");
  const TodayProgress = new Function("t", "h", `${client.slice(start, end)}\nreturn TodayProgress;`)(t, h);
  const tree = TodayProgress({ plan: { createdToday: 2, reviewedToday: 3, pagesCreatedToday: 4, notesToday: 1 } });
  assert.equal(tree.children[0].children[1].children[0], "新建 2 张卡 · 复习 3 次 · 新页 4 张");
  const cells = tree.children[1].children.map((cell) => [cell.children[0].children[0], cell.children[1].children[0]]);
  assert.deepEqual(cells, [["2 张", "新建卡"], ["3 次", "今天已回忆"], ["4 页", "新建知识页"]]);
  assert.notEqual(TodayProgress({ plan: { createdToday: 0, reviewedToday: 0, pagesCreatedToday: 1 } }), null, "只有新建知识页也是今天的进展");
  assert.equal(TodayProgress({ plan: { createdToday: 0, reviewedToday: 0, pagesCreatedToday: 0, notesToday: 99 } }), null, "只有旧随记计数不能撑出进展区块");
  assert.ok(client.includes('"新建 {0} 张卡 · 复习 {1} 次 · 新页 {2} 张": "Added {0} cards · Reviewed {1} times · {2} new pages"'), "英文文案表应同步三格摘要");
  assert.ok(client.includes('t("新建 {0} 张卡 · 复习 {1} 次 · 新页 {2} 张", [newCards, reviewed, newPages])'), "摘要要用带单位的本地化文案");
  assert.ok(!client.includes("笔记落账") && !client.includes("notesToday"), "今日进展不再露出随记计数");
});

test("D01：启动/今天/收尾的计数与环标签不再把事件次数冒称旧卡过线", () => {
  assert.ok(client.includes('"次": "times"') && client.includes('"{0} 次": "{0} times"'), "英文单位表补充次数");
  assert.ok(client.includes('"{0} 条": "{0} notes"'), "英文单位表补充笔记条数");
  assert.ok(client.includes('t("近 7 天复习（次）"), t("{0} 次", [data.weekly?.totals?.reviews ?? 0])'), "启动屏近 7 天复习标明事件次数，且不回退到口径不同的全部回忆事件数");
  assert.ok(!client.includes("data.goal?.doneWeekReviews ?? 0"), "启动页的复习事件数不能用包含新卡首学在内的全部回忆事件回退冒充");
  assert.ok(client.includes('t("{0} 次", [reviewedToday])') && client.includes('t("{0} 张", [todayTotal])'), "收尾统计区分事件次数与去重卡数");
  assert.ok(client.includes('t("{0} 次", [doneToday])') && client.includes('small: t("今天已回忆")'), "今天环显示已记录次数，不再宣称旧卡已过");
  assert.ok(!client.includes('big: String(doneToday), small: t("旧卡已过")'), "不再把含新卡、低分记录的 doneToday 叫旧卡已过");
  assert.ok(client.includes('t("今天已回忆 · {0} 张", [doneTotal])'), "今天屏已过清单是去重卡数（全量），要写张");
});
