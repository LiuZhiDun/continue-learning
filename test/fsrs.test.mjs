import test from "node:test";
import assert from "node:assert/strict";
import { createScheduler, emptyCardFields, scheduleCard } from "../src/core/fsrs.mjs";
import { NOW } from "./helpers.mjs";

test("新卡评 3 先进入 learning（10 分钟步进），再评进入 review", () => {
  const scheduler = createScheduler({ requestRetention: 0.9 });
  const card = emptyCardFields(NOW);
  const first = scheduleCard(card, NOW, 3, scheduler);
  assert.equal(first.card.reps, 1);
  assert.equal(first.card.state, "learning");
  assert.ok(new Date(first.card.due).getTime() > NOW.getTime());

  const second = scheduleCard(first.card, new Date(first.card.due), 3, scheduler);
  assert.equal(second.card.state, "review");
  assert.ok(second.intervalDays >= 1);
});

test("新卡评 0 留在 learning", () => {
  const scheduler = createScheduler({ requestRetention: 0.9 });
  const result = scheduleCard(emptyCardFields(NOW), NOW, 0, scheduler);
  assert.equal(result.card.state, "learning");
});

test("review 卡评 0 进入 relearning", () => {
  const scheduler = createScheduler();
  const first = scheduleCard(emptyCardFields(NOW), NOW, 3, scheduler);
  const second = scheduleCard(first.card, new Date(first.card.due), 3, scheduler);
  const third = scheduleCard(second.card, new Date(second.card.due), 0, scheduler);
  assert.equal(third.card.state, "relearning");
  assert.ok(third.intervalDays < 1);
});
