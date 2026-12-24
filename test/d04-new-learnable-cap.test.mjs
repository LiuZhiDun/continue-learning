import test from "node:test";
import assert from "node:assert/strict";
import { buildQueue, reviewStatus } from "../src/core/queue.mjs";
import { buildToday } from "../src/core/today.mjs";
import { buildContextBrief } from "../src/core/context-brief.mjs";
import { reminderCheck } from "../src/core/status.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { cardFixture, tempStore, NOW } from "./helpers.mjs";

const DAY = 86400000;

/** 今天已记录一次复习事件，但该卡昨天也复习过（不占今天的新卡额度）。 */
function seedReviewedToday(store, { project = "p1", id = "old-1", count = 1 } = {}) {
  store.appendCardEvent(cardFixture({
    id,
    project,
    state: "review",
    due: new Date(NOW.getTime() + DAY).toISOString(),
  }), "card_created");
  store.appendReview({
    v: 1,
    id: `${id}-r0`,
    cardId: id,
    sessionId: null,
    project,
    reviewedAt: new Date(NOW.getTime() - DAY).toISOString(),
    rating: 3,
    reviewKind: "review",
  });
  for (let i = 0; i < count; i += 1) {
    store.appendReview({
      v: 1,
      id: `${id}-r${i + 1}`,
      cardId: id,
      sessionId: null,
      project,
      reviewedAt: new Date(NOW.getTime() - i * 1000).toISOString(),
      rating: 3,
      reviewKind: "review",
    });
  }
}

function seedNew(store, count, { project = "p1" } = {}) {
  for (let i = 0; i < count; i += 1) {
    store.appendCardEvent(cardFixture({
      id: `new-${i + 1}`,
      project,
      state: "new",
      due: NOW.toISOString(),
      reps: 0,
      createdAt: new Date(NOW.getTime() + i).toISOString(),
    }), "card_created");
  }
}

function seedDue(store, count, { project = "p1" } = {}) {
  for (let i = 0; i < count; i += 1) {
    store.appendCardEvent(cardFixture({
      id: `due-${i + 1}`,
      project,
      state: "review",
      due: new Date(NOW.getTime() - (i + 1) * 1000).toISOString(),
    }), "card_created");
  }
}

test("D04：每日总上限用尽后，queue/today/reviewStatus/context-brief/reminder 不再承诺可学新卡", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "dailyCap", value: 1 });
  setConfigValue(store, { key: "newPerDay", value: 5 });
  seedReviewedToday(store);
  seedNew(store, 2);

  const today = buildToday(store, { now: NOW, project: "p1" });
  assert.equal(today.newQuota, 5, "新卡额度本身未用");
  assert.equal(today.newAvailable, 2, "库内还有新卡");
  assert.equal(today.newLearnable, 0, "每日总上限用完时真实可学为 0");
  assert.equal(today.planned, 0);
  assert.equal(today.minutes, 0);
  assert.match(today.reason, /今日已到上限/);
  assert.doesNotMatch(today.reason, /新卡还能学|新卡已学完/, "不能把总上限用尽说成新卡学完");

  const queue = buildQueue(store, { now: NOW, project: "p1", mode: "standard" });
  assert.equal(queue.new.quotaLeft, 5);
  assert.equal(queue.new.available, 2);
  assert.equal(queue.new.learnable, 0);
  assert.equal(queue.capped, true);
  assert.deepEqual(queue.items, [], "队列实际无可取卡");

  const status = reviewStatus(store, { now: NOW, project: "p1" });
  assert.equal(status.new.quotaLeft, 5);
  assert.equal(status.new.available, 2);
  assert.equal(status.new.learnable, 0, "cl_review_queue 头行与队列同口径");

  const brief = buildContextBrief(store, { project: "p1", now: NOW });
  assert.match(brief.text, /新卡可学 0 张/);
  assert.doesNotMatch(brief.text, /新卡可学 [1-9]/);

  const reminder = reminderCheck(store, { now: NOW, project: "p1" });
  assert.equal(reminder.ok, false);
  assert.equal(reminder.reason, "empty", "总上限用完时不再提醒可学新卡");
});

test("D04：每日总上限只剩部分额度时，新卡可学取额度/库存/剩余总上限三者最小且各出口一致", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "dailyCap", value: 3 });
  setConfigValue(store, { key: "newPerDay", value: 5 });
  seedReviewedToday(store);
  seedNew(store, 5);

  const today = buildToday(store, { now: NOW, project: "p1" });
  assert.equal(today.newQuota, 5);
  assert.equal(today.newAvailable, 5);
  assert.equal(today.newLearnable, 2);
  assert.equal(today.planned, 2);
  assert.equal(today.minutes, 4);
  assert.match(today.reason, /新卡还能学 2 张/);

  const queue = buildQueue(store, { now: NOW, project: "p1", mode: "standard" });
  assert.equal(queue.new.learnable, 2);
  assert.equal(queue.items.length, 2, "队列实际可取数量不超过剩余总上限");

  const status = reviewStatus(store, { now: NOW, project: "p1" });
  assert.equal(status.new.learnable, 2, "reviewStatus 与 queue/today 同口径");

  const brief = buildContextBrief(store, { project: "p1", now: NOW });
  assert.match(brief.text, /新卡可学 2 张/);

  const reminder = reminderCheck(store, { now: NOW, project: "p1" });
  assert.equal(reminder.ok, true);
  assert.equal(reminder.newLearnable, 2);
});

test("D04：到期旧卡与 New 卡共存时，planned/minutes/队列实际取卡与真实可学数一致", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "dailyCap", value: 4 });
  setConfigValue(store, { key: "newPerDay", value: 5 });
  seedReviewedToday(store);
  seedDue(store, 2);
  seedNew(store, 5);

  const today = buildToday(store, { now: NOW, project: "p1" });
  assert.equal(today.newLearnable, 3, "remainingCap=4-1=3");
  assert.equal(today.planned, 3);
  assert.equal(today.minutes, 6);

  const queue = buildQueue(store, { now: NOW, project: "p1", mode: "standard" });
  assert.equal(queue.new.learnable, 3);
  assert.equal(queue.items.length, today.planned);
  assert.equal(reviewStatus(store, { now: NOW, project: "p1" }).new.learnable, 3);
});

test("D04/D31：剩余总上限按整个工作区累计，旧标签不再隔离每日额度", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "dailyCap", value: 2 });
  setConfigValue(store, { key: "newPerDay", value: 5 });
  seedReviewedToday(store, { project: "p2", id: "other-old", count: 2 });
  seedNew(store, 3, { project: "p1" });

  const today = buildToday(store, { now: NOW, project: "p1" });
  assert.equal(today.reviewedToday, 2, "旧 project 标签 p2 的今日记录也计入工作区已复习次数");
  assert.equal(today.newLearnable, 0, "工作区今日已复习 2 次，达到 dailyCap=2，不能再学新卡");
  assert.equal(buildQueue(store, { now: NOW, project: "p1", mode: "standard" }).new.learnable, 0);
  assert.equal(reviewStatus(store, { now: NOW, project: "p1" }).new.learnable, 0);
  const p1Reminder = reminderCheck(store, { now: NOW, project: "p1" });
  assert.equal(p1Reminder.ok, false);
  assert.equal(p1Reminder.reason, "empty", "空提醒保持既有契约，不为测试多吐 newLearnable 字段");
  assert.equal(p1Reminder.newLearnable ?? 0, 0);
});

test("D04/D31：今日新卡额度按工作区累计，旧标签的新卡不能绕过 newPerDay", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "dailyCap", value: 20 });
  setConfigValue(store, { key: "newPerDay", value: 1 });
  store.appendCardEvent(cardFixture({
    id: "legacy-new",
    project: "p2",
    state: "review",
    due: new Date(NOW.getTime() + DAY).toISOString(),
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  }), "card_created");
  store.appendReview({
    v: 1,
    id: "legacy-new-r1",
    cardId: "legacy-new",
    sessionId: null,
    project: "p2",
    reviewedAt: NOW.toISOString(),
    rating: 3,
    reviewKind: "learn",
  });
  seedNew(store, 2, { project: "p1" });

  const today = buildToday(store, { now: NOW, project: "p1" });
  assert.equal(today.newQuota, 0, "旧标签 p2 今天首次学的新卡也消耗工作区新卡额度");
  assert.equal(today.newAvailable, 2);
  assert.equal(today.newLearnable, 0);
  assert.equal(today.planned, 0);
  const queue = buildQueue(store, { now: NOW, project: "p1", mode: "new" });
  assert.equal(queue.new.quotaLeft, 0);
  assert.equal(queue.new.learnable, 0);
  assert.deepEqual(queue.items, [], "新卡模式也不能靠旧标签越过工作区额度取卡");
  const status = reviewStatus(store, { now: NOW, project: "p1" });
  assert.equal(status.new.quotaLeft, 0);
  assert.equal(status.new.learnable, 0);
  const reminder = reminderCheck(store, { now: NOW, project: "p1" });
  assert.equal(reminder.ok, false);
  assert.equal(reminder.reason, "empty");
});
