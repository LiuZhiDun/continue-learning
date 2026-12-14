import test from "node:test";
import assert from "node:assert/strict";
import { computeStreak, forecastDue, buildToday } from "../src/core/today.mjs";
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
