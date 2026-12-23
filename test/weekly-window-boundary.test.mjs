import test from "node:test";
import assert from "node:assert/strict";
import { weeklySummary } from "../src/core/status.mjs";
import { localIso } from "../src/core/time.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

function log(id, cardId, reviewedAt, reviewKind = "review") {
  return { v: 1, id, cardId, sessionId: "s-week", project: "p1", reviewedAt, rating: 3, reviewKind, durationMs: 1000 };
}

test("周摘要边界：按 dayStartHour 的 7 个日历天，新卡按有效 createdAt，两端都含但不含未来", async () => {
  const { store } = await tempStore();
  store.config.dayStartHour = 8;
  // dayStartHour 是进程本地时区的时钟；用本地构造的同一时刻计算期望，CI 的 UTC 也能运行。
  const now = new Date(2026, 11, 23, 10, 0, 0);
  const since = new Date(2026, 11, 17, 8, 0, 0);
  const beforeSince = new Date(since.getTime() - 1).toISOString();
  const afterNow = new Date(now.getTime() + 1).toISOString();

  const oldCreated = "2026-12-01T10:00:00+08:00";
  for (const id of ["c-before", "c-learn", "c-review", "c-future"]) {
    store.appendCardEvent(cardFixture({ id, project: "p1", createdAt: oldCreated }), "card_created");
  }
  store.appendReview(log("r-before", "c-before", beforeSince));
  store.appendReview(log("r-learn", "c-learn", since.toISOString(), "learn"));
  store.appendReview(log("r-review", "c-review", new Date(now.getTime() - 2 * 3600000).toISOString()));
  store.appendReview(log("r-future", "c-future", afterNow));

  for (const [id, createdAt] of [["c-new-before", beforeSince], ["c-new-at", since.toISOString()], ["c-new-after", afterNow]]) {
    store.appendCardEvent(cardFixture({ id, project: "p1", createdAt }), "card_created");
  }

  const summary = weeklySummary(store, { project: "p1", now });
  assert.equal(summary.since, localIso(since));
  assert.deepEqual(summary.days.map((day) => day.date), [
    "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23",
  ], "7 根日柱从同一 dayStartHour 起点到当天");
  assert.equal(summary.totals.learnedCards, 1, "恰在 since 的首学计入");
  assert.equal(summary.totals.learnedReviews, 1);
  assert.equal(summary.totals.cards, 1, "since 前 1 毫秒和 now 后 1 毫秒的 review 都不计");
  assert.equal(summary.totals.reviews, 1);
  assert.equal(summary.totals.allCards, 2);
  assert.equal(summary.totals.newCards, 1, "只计 [since, now] 内有效 createdAt 的卡");
  assert.equal(summary.days[0].learned, 1, "首根日柱落在 since 所在 dayStartHour 日");
  assert.equal(summary.days[0].reviewedOnly, 0, "since 前 1ms 的复习不计入首日");
  assert.equal(summary.days[6].reviewedOnly, 1, "当天 dayStartHour 后、now 前计入末根日柱");
});
