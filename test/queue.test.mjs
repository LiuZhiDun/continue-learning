import test from "node:test";
import assert from "node:assert/strict";
import { buildQueue, introducedToday, reviewStatus } from "../src/core/queue.mjs";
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

test("新卡额度按工作区算：历史标签不隔离今日首次开始消耗（BUG-77 单工作区契约）", async () => {
  const { store } = await tempStore();
  const now = NOW;
  store.appendCardEvent(cardFixture({ id: "p2-new", project: "p2", state: "new", createdAt: now.toISOString() }), "card_created");
  store.appendCardEvent(cardFixture({ id: "p1-new", project: "p1", state: "new", createdAt: now.toISOString() }), "card_created");
  // 旧来源 p2 今天首次复习 → 计入全工作区「今日已引入」，显式 p1 也共用额度。
  store.appendReview({ v: 1, id: "r-p2", cardId: "p2-new", sessionId: "s2", project: "p2", reviewedAt: now.toISOString(), rating: 3, reviewKind: "learn", durationMs: 1000 });
  const queue = buildQueue(store, { now, project: "p1", mode: "standard", dayStartHour: 4 });
  assert.equal(queue.new.quotaLeft, 4, "工作区今日已首次开始 1 张，额度扣 1");
  assert.deepEqual(queue.items.map((card) => card.id), ["p2-new", "p1-new"], "新卡库存覆盖工作区全部历史来源");
});

test("标准模式先取到期卡，历史项目标签不隐藏其他到期卡", async () => {
  const { store } = await tempStore();
  await seed(store);
  const queue = buildQueue(store, { now: NOW, project: "p1", mode: "standard" });
  assert.equal(queue.items[0].id, "due");
  assert.deepEqual(queue.items.slice(0, 2).map((card) => card.id).sort(), ["due", "other"]);
  assert.equal(queue.due.total, 2);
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


test("新卡额度按工作区计：所有历史来源共享每日额度，不因旧标签归零或恢复（BUG-75）", async () => {
  const { store } = await tempStore();
  const now = NOW;
  // 别的项目今天已经引入 5 张
  for (let i = 0; i < 5; i += 1) {
    store.appendCardEvent(
      cardFixture({ id: `other-${i}`, project: "p2", state: "learning", due: now.toISOString() }),
      "card_created",
    );
    store.appendReview({ cardId: `other-${i}`, project: "p2", rating: 3, reviewedAt: now.toISOString(), sessionId: null });
  }
  store.appendCardEvent(cardFixture({ id: "mine", project: "p1", state: "new", due: now.toISOString() }), "card_created");

  const statusP1 = reviewStatus(store, { now, project: "p1" });
  assert.equal(statusP1.new.quotaLeft, 0, "工作区今日已引入 5 张，额度已用完");
  assert.equal(introducedToday(store, now, store.config.dayStartHour ?? 4, "p1"), 5, "显式旧标签也返回全工作区计数");
  assert.equal(introducedToday(store, now, store.config.dayStartHour ?? 4, "p2"), 5);
});

test("新卡可学 = min(额度, 库存)：额度没用完但库空时不虚报", async () => {
  const { store } = await tempStore();
  const empty = buildQueue(store, { now: NOW, project: "p1", mode: "standard" });
  assert.equal(empty.new.quotaLeft, 5, "额度仍是配置口径");
  assert.equal(empty.new.available, 0, "库里没有新卡");
  assert.equal(empty.new.learnable, 0, "可学新卡不能虚报成额度");
  assert.deepEqual(empty.items, []);
  store.appendCardEvent(cardFixture({ id: "n1", project: "p1", state: "new", createdAt: NOW.toISOString() }), "card_created");
  store.appendCardEvent(cardFixture({ id: "n2", project: "p1", state: "new", createdAt: NOW.toISOString() }), "card_created");
  const q = buildQueue(store, { now: NOW, project: "p1", mode: "standard" });
  assert.equal(q.new.available, 2);
  assert.equal(q.new.learnable, 2);
  const st = reviewStatus(store, { now: NOW, project: "p1" });
  assert.equal(st.new.quotaLeft, 5);
  assert.equal(st.new.available, 2);
  assert.equal(st.new.learnable, 2);
});

test("BUG-117 新卡模式只出新卡：不混入到期旧卡，受额度与 limit 约束", async () => {
  const { store } = await tempStore();
  await seed(store); // p1 有 1 张到期旧卡 due
  for (const [id, at] of [
    ["n1", new Date(NOW.getTime() - 3000).toISOString()],
    ["n2", new Date(NOW.getTime() - 2000).toISOString()],
    ["n3", new Date(NOW.getTime() - 1000).toISOString()],
  ]) {
    store.appendCardEvent(cardFixture({ id, project: "p1", state: "new", reps: 0, due: NOW.toISOString(), createdAt: at }), "card_created");
  }
  const queue = buildQueue(store, { now: NOW, project: "p1", mode: "new", limit: 2 });
  assert.equal(queue.due.total, 2, "工作区两张历史到期旧卡仍计入统计，但不能进新卡模式队列");
  assert.deepEqual(queue.items.map((card) => card.id), ["n1", "n2"]);
  assert.equal(queue.limit, 2);

  store.config.newPerDay = 1;
  store.appendReview({ v: 1, id: "r-n1", cardId: "n1", sessionId: "s-new", project: "p1", reviewedAt: NOW.toISOString(), rating: 3, reviewKind: "learn", durationMs: 1000 });
  const blocked = buildQueue(store, { now: NOW, project: "p1", mode: "new", limit: 2 });
  assert.equal(blocked.new.quotaLeft, 0, "今日新卡额度已用完");
  assert.deepEqual(blocked.items, []);
});
