import test from "node:test";
import assert from "node:assert/strict";
import { fitStabilityScale, MIN_SAMPLES } from "../src/core/optimize.mjs";
import { createScheduler, scheduleCard } from "../src/core/fsrs.mjs";
import { cardFixture } from "./helpers.mjs";

test("样本不足时拒绝拟合", () => {
  assert.throws(() => fitStabilityScale([{ stabilityBefore: 1, elapsedDaysBefore: 1, rating: 3 }]), /样本不足/);
});

test("全成功样本把 scale 推向更大", () => {
  const reviews = Array.from({ length: MIN_SAMPLES + 5 }, () => ({
    stabilityBefore: 10,
    elapsedDaysBefore: 6,
    rating: 4,
  }));
  const fit = fitStabilityScale(reviews);
  assert.equal(fit.sampleSize, reviews.length);
  assert.ok(fit.bestScale > 1, `bestScale=${fit.bestScale}`);
});

test("scheduler.scale 缩放 stability", () => {
  const card = cardFixture({ state: "review", stability: 5, difficulty: 5, reps: 2 });
  const now = new Date("2026-12-09T20:00:00+08:00");
  const base = scheduleCard(card, now, 3, createScheduler());
  const scaledScheduler = createScheduler();
  scaledScheduler.scale = 2;
  const scaled = scheduleCard(card, now, 3, scaledScheduler);
  assert.ok(scaled.card.stability > base.card.stability * 1.5);
});
