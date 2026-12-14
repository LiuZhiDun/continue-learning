import test from "node:test";
import assert from "node:assert/strict";
import { daysLeftFor } from "../src/core/goal-days.mjs";
import { buildToday } from "../src/core/today.mjs";
import { goalStatus } from "../src/core/status.mjs";
import { buildStageReview } from "../src/core/stage.mjs";
import { tempStore } from "./helpers.mjs";

const NOW = new Date("2026-12-14T15:52:00");

test("目标剩余天数：today / status / stage 三处必须一致（BUG-91）", async () => {
  const { store } = await tempStore();
  store.config.goals = { title: "插件项目", target: "2026-12-24", weeklyMinutes: 600 };
  const a = buildToday(store, { now: NOW, project: null }).goal.daysLeft;
  const b = goalStatus(store, { now: NOW }).daysLeft;
  const c = buildStageReview(store, { now: NOW, project: null }).goal.daysLeft;
  assert.equal(a, b);
  assert.equal(b, c);
  assert.equal(a, 10);
});

test("目标剩余天数：当天为 0、过期不为负、坏日期为 null（BUG-91）", () => {
  assert.equal(daysLeftFor("2026-12-14", NOW), 0);
  assert.equal(daysLeftFor("2026-12-15", new Date("2026-12-14T00:00:00")), 1);
  assert.equal(daysLeftFor("2026-12-14", new Date("2026-12-14T00:00:00")), 0);
  assert.equal(daysLeftFor("2026-12-01", NOW), 0);
  assert.equal(daysLeftFor("not-a-date", NOW), null);
  assert.equal(daysLeftFor(null, NOW), null);
});
