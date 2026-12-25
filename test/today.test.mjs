import test from "node:test";
import assert from "node:assert/strict";
import { computeStreak, forecastDue, buildToday, shiftDay } from "../src/core/today.mjs";
import { dayKey, startOfDay } from "../src/core/time.mjs";
import { goalStatus } from "../src/core/status.mjs";
import { goalWeekProgress } from "../src/core/goal-progress.mjs";
import { addCards } from "../src/core/cards.mjs";
import { tempStore } from "./helpers.mjs";

const NOW = new Date("2026-12-10T10:00:00");

test("streak：今天未复习也能从昨天续上", () => {
  const reviews = [
    { reviewedAt: new Date("2026-12-08T21:00:00").toISOString() },
    { reviewedAt: new Date("2026-12-09T21:00:00").toISOString() },
  ];
  const streak = computeStreak(reviews, { now: NOW, dayStartHour: 4, graceDays: 0 });
  assert.equal(streak.current, 2);
});

test("streak：宽限天数内断签不清零", () => {
  const reviews = [
    { reviewedAt: new Date("2026-12-05T21:00:00").toISOString() },
    { reviewedAt: new Date("2026-12-06T21:00:00").toISOString() },
  ];
  // 12-07..12-09 断签 3 天；宽限 3 天时仍算 2 天连续。
  const streak = computeStreak(reviews, { now: NOW, dayStartHour: 4, graceDays: 3 });
  assert.equal(streak.current, 2);
  assert.equal(streak.graceUsed, 3);
  const strict = computeStreak(reviews, { now: NOW, dayStartHour: 4, graceDays: 0 });
  assert.equal(strict.current, 0);
});

test("forecast：未来 7 天按到期日分桶", async () => {
  const { store } = await tempStore();
  await addCards(store, {
    project: "p",
    cards: [
      { front: "a", source: { kind: "self" } },
      { front: "b", source: { kind: "self" } },
    ],
  });
  const [card] = store.listCards();
  card.state = "review";
  card.due = new Date("2026-12-12T09:00:00").toISOString();
  const buckets = forecastDue(store, { now: NOW, project: "p", days: 7, dayStartHour: 4 });
  assert.equal(buckets.length, 7);
  assert.equal(buckets[0].count, 0);
  assert.ok(buckets.some((bucket) => bucket.day === "2026-12-12" && bucket.count >= 1));
});

test("buildToday：预算与目标倒计时", async () => {
  const { store } = await tempStore();
  store.config.goals = { title: "Agent 入门", target: "2026-12-20", weeklyMinutes: 140, graceDays: 1, outcome: "能讲清四个组件" };
  const today = buildToday(store, { now: NOW, project: null });
  assert.equal(today.budgetMinutes, 20);
  // 统一口径（BUG-91）：目标日 00:00 起算，2026-12-20 - 2026-12-10T10:00 = 9.4 天，向上取整 10。
  assert.equal(today.goal.daysLeft, 10);
  assert.equal(today.goal.outcome, "能讲清四个组件");
  assert.equal(today.streak.graceDays, 1);
  assert.ok(Array.isArray(today.forecast) && today.forecast.length === 7);
});

test("buildToday：今日进展只计入新收卡，旧随记文件不再计入也不提供 notesToday", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-15T13:30:00+08:00");
  store.now = () => now;
  await addCards(store, {
    project: "p",
    cards: [
      { front: "新收卡一", source: { kind: "self" } },
      { front: "新收卡二", source: { kind: "self" } },
    ],
  });
  // 旧版遗留文件即使还在，也不再被读取为今日进展。
  const fs = await import("node:fs");
  const path = await import("node:path");
  fs.writeFileSync(path.join(store.dir, "learning_notes.md"), "## 2026-12-15 13:00\n[project:p] 旧随记\n");
  const today = buildToday(store, { now, project: "p" });
  assert.equal(today.reviewedToday, 0, "建卡不等于复习次数");
  assert.equal(today.createdToday, 2);
  assert.ok(!("notesToday" in today), "旧随记计数字段已退休");
  const other = buildToday(store, { now, project: "q" });
  assert.equal(other.createdToday, 2, "显式历史标签不隐藏工作区新卡");
  assert.ok(!("notesToday" in other), "旧随记文件不影响任何标签的今日回执");
});

test("buildToday：可学新卡 = min(额度, 库存)，空库不虚报", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-10T10:00:00");
  const empty = buildToday(store, { now, project: "p" });
  assert.equal(empty.newQuota, 5);
  assert.equal(empty.newAvailable, 0);
  assert.equal(empty.newLearnable, 0);
  assert.equal(empty.planned, 0);
  assert.doesNotMatch(empty.reason, /新卡还能学/);
  await addCards(store, {
    project: "p",
    cards: [
      { front: "可学一", source: { kind: "self" } },
      { front: "可学二", source: { kind: "self" } },
    ],
  });
  const today = buildToday(store, { now, project: "p" });
  assert.equal(today.newAvailable, 2);
  assert.equal(today.newLearnable, 2);
  assert.equal(today.planned, 2);
  assert.match(today.reason, /新卡还能学 2 张/);
});

test("BUG-163：今日目标摘要与目标查看共用同一份本周复习进度（张数/次数/范围/7 天边界）", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-22T12:00:00.000Z");
  // 含今天的 7 个逻辑日：首个逻辑日（dayStartHour=4）的起点，不是滚动 7×24h。
  const since = startOfDay(shiftDay(dayKey(now, 4), -6), 4).getTime();
  store.config.goals = { title: "演示目标", weeklyMinutes: 300, scope: "p" };
  await addCards(store, {
    project: "p",
    cards: [
      { front: "同卡两次", source: { kind: "self" } },
      { front: "另一张", source: { kind: "self" } },
    ],
  });
  store.appendReview({ id: "r-boundary-in", cardId: "card-a", project: "p", reviewedAt: new Date(since).toISOString(), rating: 3 });
  store.appendReview({ id: "r-same-card", cardId: "card-a", project: "p", reviewedAt: new Date(now.getTime() - 1000).toISOString(), rating: 4 });
  store.appendReview({ id: "r-second-card", cardId: "card-b", project: "p", reviewedAt: new Date(now.getTime() - 2000).toISOString(), rating: 3 });
  store.appendReview({ id: "r-other-project", cardId: "card-q", project: "q", reviewedAt: new Date(now.getTime() - 3000).toISOString(), rating: 3 });
  store.appendReview({ id: "r-expired", cardId: "card-c", project: "p", reviewedAt: new Date(since - 1).toISOString(), rating: 3 });

  const status = goalStatus(store, { now });
  const today = buildToday(store, { now, project: "p" });
  const otherDay = buildToday(store, { now, project: "q" });
  assert.equal(today.goal.doneThisWeek, 3, "同一张卡多次复习只算一张；旧标签不隔离，超过 7 天不计");
  assert.equal(today.goal.doneWeekReviews, 4, "次数计目标周窗口内全部复习事件");
  assert.equal(otherDay.goal.doneThisWeek, 3, "目标周进度属于整个工作区，不随今日旧 project 参数裁剪");
  assert.equal(otherDay.goal.doneWeekReviews, 4, "切换今日旧标签仍显示同一工作区的周进度");
  assert.equal(today.goal.doneThisWeek, status.doneThisWeek);
  assert.equal(today.goal.doneWeekReviews, status.doneWeekReviews);
  assert.equal(today.goal.daysLeft, status.daysLeft);
});

test("BUG-163：目标本周没有复习时两个字段仍为 0", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-22T12:00:00.000Z");
  store.config.goals = { title: "空进度目标", weeklyMinutes: 60 };
  const status = goalStatus(store, { now });
  const today = buildToday(store, { now, project: "p" });
  assert.equal(status.doneThisWeek, 0);
  assert.equal(status.doneWeekReviews, 0);
  assert.equal(today.goal.doneThisWeek, 0);
  assert.equal(today.goal.doneWeekReviews, 0);
  assert.deepEqual(goalWeekProgress(store, null, { now }), { cards: [], weekReviews: [], doneThisWeek: 0, doneWeekReviews: 0 });
});
