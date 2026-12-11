import test from "node:test";
import assert from "node:assert/strict";
import { buildQueue, reviewStatus } from "../src/core/queue.mjs";
import { computeStreak } from "../src/core/today.mjs";
import { localIso } from "../src/core/time.mjs";
import { cardFixture, tempStore, NOW } from "./helpers.mjs";

async function seed(store) {
  store.appendCardEvent(
    cardFixture({ id: "due", project: "p1", tags: ["来源/笔记"], due: new Date(NOW.getTime() - 1000).toISOString() }),
    "card_created",
  );
  store.appendCardEvent(
    cardFixture({ id: "future", project: "p1", due: new Date(NOW.getTime() + 3 * 86400000).toISOString() }),
    "card_created",
  );
  store.appendCardEvent(
    cardFixture({ id: "other", project: "p2", due: new Date(NOW.getTime() - 1000).toISOString() }),
    "card_created",
  );
}

test("标准模式先取到期卡，按项目过滤", async () => {
  const { store } = await tempStore();
  await seed(store);
  const queue = buildQueue(store, { now: NOW, project: "p1", mode: "standard" });
  assert.equal(queue.items[0].id, "due");
  assert.ok(queue.items.every((card) => card.project === "p1"));
  assert.equal(queue.due.total, 1);
});

test("通用区项目为 null", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "any", project: null, state: "new", due: NOW.toISOString() }), "card_created");
  const queue = buildQueue(store, { now: NOW, project: null, mode: "standard" });
  assert.ok(queue.items.some((card) => card.id === "any"));
});

test("轻度模式只看到期且最多 3 张", async () => {
  const { store } = await tempStore();
  for (let i = 0; i < 5; i += 1) {
    store.appendCardEvent(
      cardFixture({ id: `d${i}`, due: new Date(NOW.getTime() - 1000 * (i + 1)).toISOString() }),
      "card_created",
    );
  }
  const queue = buildQueue(store, { now: NOW, project: "p1", mode: "light" });
  assert.equal(queue.items.length, 3);
});

test("新卡有每日上限，reviewStatus 给出心跳", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "new1", state: "new", due: NOW.toISOString(), reps: 0 }), "card_created");
  const status = reviewStatus(store, { now: NOW, project: "p1" });
  assert.equal(status.new.quotaLeft, 5);
  assert.equal(status.due.total, 0);
  assert.equal(typeof status.streak.days, "number");
});

test("streak：reviewStatus 与 computeStreak 同口径（cl_today 与 cl_review_queue 不打架）", async () => {
  const { store } = await tempStore();
  store.reviews.push({ reviewedAt: localIso(new Date(NOW.getTime() - 86400000)) });
  const status = reviewStatus(store, { now: NOW, dayStartHour: 4 });
  const streak = computeStreak(store.reviews, { now: NOW, dayStartHour: 4, graceDays: store.config.goals?.graceDays ?? 0 });
  assert.equal(status.streak.days, 1);
  assert.equal(status.streak.days, streak.current);
});
