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
  assert.equal(project.todayDone, 3, "p1 自己的 3 次回忆计入今日；p2 的那次不串台");
  assert.equal(project.reviewedToday, undefined, "reviewStatus 的旧字段保持不变");
  assert.equal(project.reviewedCardsToday, 2, "p1 只复习过 a、b 两张去重卡");
  const other = reviewStatus(store, { project: "p2", now: NOW });
  assert.equal(other.todayDone, 1);
  assert.equal(other.reviewedCardsToday, 1, "p2 的重合 cardId 也只算自己的去重卡");

  for (const [id, cardId] of [["r5", undefined], ["r6", null], ["r7", ""], ["r8", "   "]]) {
    store.appendReview({ id, cardId, project: "p1", reviewedAt: at, rating: 3 });
  }
  const malformed = reviewStatus(store, { project: "p1", now: NOW });
  const malformedToday = buildToday(store, { project: "p1", now: NOW });
  assert.equal(malformed.todayDone, 7, "缺卡 id 的原始日志仍是 7 次回忆事件");
  assert.equal(malformedToday.reviewedToday, 7);
  assert.equal(malformed.reviewedCardsToday, 2, "cl_review_queue 只数两张有效去重卡");
  assert.equal(malformedToday.reviewedCardsToday, 2, "cl_today 用同一个去重定义，不把无主日志当卡");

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

test("D01：今日进展三格与摘要用同一种单位（去重卡写张、次数写次、笔记写条）", () => {
  const t = (key, args = []) => key.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));
  const h = (tag, props, ...children) => ({ tag, props: props ?? {}, children });
  const start = client.indexOf("function TodayProgress(");
  const end = client.indexOf("const FLOW_STEPS", start);
  assert.ok(start >= 0 && end > start, "TodayProgress 抽取边界缺失");
  const TodayProgress = new Function("t", "h", `${client.slice(start, end)}\nreturn TodayProgress;`)(t, h);
  const tree = TodayProgress({ plan: { createdToday: 2, reviewedToday: 3, notesToday: 1 } });
  assert.equal(tree.children[0].children[1].children[0], "新建 2 张 · 复习 3 次 · 笔记 1 条");
  const cells = tree.children[1].children.map((cell) => [cell.children[0].children[0], cell.children[1].children[0]]);
  assert.deepEqual(cells, [["2 张", "新建卡"], ["3 次", "今天已复习"], ["1 条", "笔记落账"]]);
  assert.equal(TodayProgress({ plan: { createdToday: 0, reviewedToday: 0, notesToday: 0 } }), null);
  assert.ok(client.includes('"新建 {0} 张 · 复习 {1} 次 · 笔记 {2} 条"'), "英文文案表也应有带单位摘要 key");
  assert.ok(client.includes("t(\"新建 {0} 张 · 复习 {1} 次 · 笔记 {2} 条\""), "摘要要用带单位的本地化文案");
});

test("D01：启动/今天/收尾的计数与环标签不再把事件次数冒称旧卡过线", () => {
  assert.ok(client.includes('"次": "times"') && client.includes('"{0} 次": "{0} times"'), "英文单位表补充次数");
  assert.ok(client.includes('"{0} 条": "{0} notes"'), "英文单位表补充笔记条数");
  assert.ok(client.includes('t("{0} 次", [data.weekly?.totals?.reviews ?? data.goal?.doneWeekReviews ?? 0])'), "启动屏近 7 天复习是事件次数");
  assert.ok(client.includes('t("{0} 次", [reviewedToday])') && client.includes('t("{0} 张", [todayCards.length])'), "收尾统计区分事件次数与去重卡数");
  assert.ok(client.includes('t("{0} 次", [doneToday])') && client.includes('small: t("今天已复习")'), "今天环显示已记录次数，不再宣称旧卡已过");
  assert.ok(!client.includes('big: String(doneToday), small: t("旧卡已过")'), "不再把含新卡、低分记录的 doneToday 叫旧卡已过");
  assert.ok(client.includes('t("今天已经过了 · {0} 张", [done.length])'), "今天屏已过清单是去重卡数，要写张");
});
