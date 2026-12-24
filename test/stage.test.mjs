import test from "node:test";
import assert from "node:assert/strict";
import { addCards } from "../src/core/cards.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { buildStageReview, stageSentence } from "../src/core/stage.mjs";
import { updatePlan } from "../src/core/plan.mjs";
import { tempStore } from "./helpers.mjs";

const NOW = new Date("2026-12-10T20:00:00+08:00");

test("阶段回顾：近 14 天计数、最弱卡与下一步", async () => {
  const { store } = await tempStore();
  addCards(store, {
    project: "p",
    cards: [
      { front: "Q1?", back: "A1", source: { kind: "note", ref: "n1.md", title: "n1" } },
      { front: "Q2?", back: "A2", source: { kind: "note", ref: "n2.md", title: "n2" } },
    ],
  });
  const sessions = new Sessions({ store, now: () => NOW });
  const s = sessions.create({ mode: "standard", project: "p" });
  const first = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 1 });
  const second = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: second.card.cardId, rating: 4 });
  // 同一张卡在近 14 天窗口内再评一次（直接追加日志），让最弱卡满足「至少试过 2 次」。
  const cardId = first.card.cardId;
  const baseLog = store.cardReviews(cardId).at(-1);
  store.appendReview({
    ...baseLog,
    id: `review-${Date.now()}-extra`,
    reviewedAt: new Date(NOW.getTime() - 3 * 86400000).toISOString(),
    rating: 1,
    reviewKind: "review",
  });
  sessions.finish({ sessionId: s.sessionId });

  const review = buildStageReview(store, { project: "p", now: NOW });
  assert.equal(review.windowDays, 14);
  assert.equal(review.reviewed, 2);
  assert.ok(review.weakest.length >= 1);
  assert.match(review.weakest[0].front, /Q/);
  assert.equal(review.weakest[0].tries, 2);
  assert.equal(review.weakest[0].passes, 0);
  assert.equal(review.weakest[0].passRate, 0);
  const sentence = stageSentence(review);
  assert.match(sentence, /近 14 天回忆过 2 张（3 次）/);
  assert.match(sentence, /下一步/);
});

test("阶段回顾：没有评分记录时给保守建议", async () => {
  const { store } = await tempStore();
  const review = buildStageReview(store, { project: "p", now: NOW });
  assert.equal(review.reviewed, 0);
  assert.equal(review.weakest.length, 0);
  assert.ok(review.next.length > 0);
});

test("阶段回顾：容器 active 时下一步指向活跃叶子章，并用「章」口径（BUG-148 回归）", async () => {
  const { store } = await tempStore();
  updatePlan(store, {
    nodes: [
      { id: "s1", title: "阶段一", kind: "concept", status: "done" },
      // BUG-159：改用自洽的 id 前缀表达阶段→章→节，dependsOn 仅作前置条件。
      { id: "s1.1", title: "章一", kind: "concept", status: "active", dependsOn: ["s1"] },
      { id: "s1.1.1", title: "节一", kind: "concept", status: "done", dependsOn: ["s1.1"] },
      { id: "s1.1.2", title: "节二", kind: "concept", status: "active", dependsOn: ["s1.1"] },
    ],
  });
  const review = buildStageReview(store, { project: "p", now: NOW });
  assert.deepEqual(review.units, { done: 1, total: 2, percent: 50 }, "容器不计入完成度");
  assert.match(review.next, /节二/);
  assert.match(review.next, /下次可以从「节二」继续/, "下一步用学习项中性口径");
  assert.match(stageSentence(review), /已完成 1\/2 个学习项/, "一句话回顾用学习项口径");
});
