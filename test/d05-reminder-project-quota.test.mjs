import test from "node:test";
import assert from "node:assert/strict";
import { reminderCheck } from "../src/core/status.mjs";
import { buildToday } from "../src/core/today.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { cardFixture, tempStore, NOW, DAY } from "./helpers.mjs";

const at = (offsetMs) => new Date(NOW.getTime() + offsetMs).toISOString();

function seedNewCard(store, { id, project }) {
  store.appendCardEvent(cardFixture({
    id,
    project,
    state: "new",
    due: at(0),
    reps: 0,
    createdAt: at(-DAY),
  }), "card_created");
}

function seedReview(store, { id, cardId, project, reviewedAt, reviewKind = "review" }) {
  store.appendReview({
    v: 1,
    id,
    cardId,
    sessionId: null,
    project,
    reviewedAt: new Date(reviewedAt).toISOString(),
    rating: 3,
    reviewKind,
  });
}

/** p2 今天首次开始 2 张；p1 今天尚未开始；两边各留 4 张未学新卡。 */
function seedTwoProjects(store, { learnedProject = "p2" } = {}) {
  for (const project of ["p1", "p2"]) {
    for (let i = 1; i <= 4; i += 1) seedNewCard(store, { id: `${project}-new-${i}`, project });
  }
  for (let i = 1; i <= 2; i += 1) {
    const id = `${learnedProject}-intro-${i}`;
    store.appendCardEvent(cardFixture({
      id,
      project: learnedProject,
      state: "learning",
      due: at(DAY),
      createdAt: at(-3600_000),
    }), "card_created");
    seedReview(store, {
      id: `${id}-first`,
      cardId: id,
      project: learnedProject,
      reviewedAt: at(-1800_000 + i * 1000),
      reviewKind: "learn",
    });
  }
}

test("D05：旧标签不隔离额度，工作区今日首次开始的 2 张同时扣 today 与 reminder 新卡额度", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "newPerDay", value: 5 });
  setConfigValue(store, { key: "dailyCap", value: 20 });
  seedTwoProjects(store, { learnedProject: "p2" });

  const today = buildToday(store, { now: NOW, project: "p1" });
  assert.equal(today.newQuota, 3, "今日首次开始 2 张，旧标签不影响全工作区额度");
  assert.equal(today.newAvailable, 8);
  assert.equal(today.newLearnable, 3);

  const reminder = reminderCheck(store, { now: NOW, project: "p1" });
  assert.equal(reminder.ok, true);
  assert.equal(reminder.newQuotaLeft, today.newQuota, "reminder 新卡额度与 core today 对齐");
  assert.equal(reminder.newAvailable, today.newAvailable);
  assert.equal(reminder.newLearnable, today.newLearnable);
  assert.equal(reminder.newQuotaLeft, 3);
  assert.equal(reminder.newLearnable, 3);
});

test("D05：无论首次开始历史来源是哪个旧标签，今日额度都在整个工作区扣减，显式 project 也一样", async () => {
  for (const project of ["p1", "p2"]) {
    const { store } = await tempStore();
    setConfigValue(store, { key: "newPerDay", value: 5 });
    setConfigValue(store, { key: "dailyCap", value: 20 });
    seedTwoProjects(store, { learnedProject: project });

    const today = buildToday(store, { now: NOW, project });
    assert.equal(today.newQuota, 3, "工作区今日已首次开始 2 张");
    assert.equal(today.newAvailable, 8);
    assert.equal(today.newLearnable, 3);

    const reminder = reminderCheck(store, { now: NOW, project });
    assert.equal(reminder.ok, true);
    assert.equal(reminder.newQuotaLeft, today.newQuota);
    assert.equal(reminder.newAvailable, today.newAvailable);
    assert.equal(reminder.newLearnable, today.newLearnable);
    assert.equal(reminder.newQuotaLeft, 3);
  }
});

test("D05：省略 project 的跨项目提醒仍按全部项目的首次开始计额度（不改省略语义）", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "newPerDay", value: 5 });
  setConfigValue(store, { key: "dailyCap", value: 20 });
  seedTwoProjects(store, { learnedProject: "p2" });

  const reminder = reminderCheck(store, { now: NOW });
  assert.equal(reminder.ok, true);
  assert.equal(reminder.newQuotaLeft, 3, "全部项目合计今日首次开始 2 张");
  assert.equal(reminder.newAvailable, 8);
  assert.equal(reminder.newLearnable, 3);
});

test("D05：旧卡今天再以 learn 记录复习，不算今日首次开始，不扣 reminder 额度", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "newPerDay", value: 5 });
  setConfigValue(store, { key: "dailyCap", value: 20 });
  for (let i = 1; i <= 3; i += 1) seedNewCard(store, { id: `p1-new-${i}`, project: "p1" });
  store.appendCardEvent(cardFixture({
    id: "p1-old",
    project: "p1",
    state: "review",
    due: at(DAY),
    createdAt: at(-3 * DAY),
  }), "card_created");
  seedReview(store, {
    id: "p1-old-yesterday",
    cardId: "p1-old",
    project: "p1",
    reviewedAt: at(-DAY),
    reviewKind: "learn",
  });
  seedReview(store, {
    id: "p1-old-today-again",
    cardId: "p1-old",
    project: "p1",
    reviewedAt: at(-1800_000),
    reviewKind: "learn",
  });

  const today = buildToday(store, { now: NOW, project: "p1" });
  assert.equal(today.newQuota, 5, "昨日已开始过的旧卡，今天再学一次不占今天的新卡额度");
  const reminder = reminderCheck(store, { now: NOW, project: "p1" });
  assert.equal(reminder.ok, true);
  assert.equal(reminder.newQuotaLeft, today.newQuota);
  assert.equal(reminder.newLearnable, today.newLearnable);
  assert.equal(reminder.newQuotaLeft, 5);
});

test("D05：今天首次开始但日志类型不是 learn，也按 core 首次开始计额度", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "newPerDay", value: 5 });
  setConfigValue(store, { key: "dailyCap", value: 20 });
  for (let i = 1; i <= 5; i += 1) seedNewCard(store, { id: `p1-new-${i}`, project: "p1" });
  store.appendCardEvent(cardFixture({
    id: "p1-first-today",
    project: "p1",
    state: "learning",
    due: at(DAY),
    createdAt: at(-3600_000),
  }), "card_created");
  seedReview(store, {
    id: "p1-first-today-review",
    cardId: "p1-first-today",
    project: "p1",
    reviewedAt: at(-1800_000),
    reviewKind: "review",
  });

  const today = buildToday(store, { now: NOW, project: "p1" });
  assert.equal(today.newQuota, 4, "首次开始口径看该卡最早复习是否在今天，不依赖本次 reviewKind");
  const reminder = reminderCheck(store, { now: NOW, project: "p1" });
  assert.equal(reminder.ok, true);
  assert.equal(reminder.newQuotaLeft, today.newQuota);
  assert.equal(reminder.newLearnable, today.newLearnable);
  assert.equal(reminder.newLearnable, 4);
});
