import test from "node:test";
import assert from "node:assert/strict";
import { coachStatus } from "../src/core/status.mjs";
import { addCards } from "../src/core/cards.mjs";
import { cardFixture, tempStore, NOW } from "./helpers.mjs";

function review(store, cardId, rating, when, errorType) {
  store.appendReview({
    v: 1,
    id: `${cardId}-${when.getTime()}`,
    cardId,
    sessionId: "s1",
    project: "p1",
    reviewedAt: when.toISOString(),
    rating,
    reviewKind: "review",
    durationMs: 5000,
    dayStartHour: 4,
    answerSummary: "",
    source: { kind: "self" },
    ...(errorType ? { errorType } : {}),
  });
}

test("首轮通过率、盲区、错题类型、掌握度", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "a", state: "review", lapses: 0 }), "card_created");
  store.appendCardEvent(cardFixture({ id: "b", state: "review", lapses: 1 }), "card_created");
  review(store, "a", 4, new Date(NOW.getTime() - 86400000));
  review(store, "b", 1, new Date(NOW.getTime() - 86400000), "concept");
  review(store, "b", 2, new Date(NOW.getTime() - 3600000), "concept");

  const status = coachStatus(store, { now: NOW, windowDays: 30, project: "p1" });
  assert.equal(status.reviews, 3);
  assert.equal(status.firstReviewPassRate, 0.5);
  assert.ok(status.blindSpots.some((item) => item.cardId === "b"));
  assert.equal(status.errorTypes.concept, 2);
  assert.equal(status.mastery.unstable + status.mastery.growing + status.mastery.stable, 2);
  assert.equal(status.days.length, 30);
});

test("coachStatus 统计来源质量：self 与外部来源分开计", async () => {
  const { store } = await tempStore();
  addCards(store, {
    project: "p1",
    cards: [
      { front: "外部来源卡", back: "a", criteria: ["x"], source: { kind: "web", ref: "https://example.com", title: "w" } },
      { front: "自查卡", back: "b", source: { kind: "self" } },
    ],
  });
  const status = coachStatus(store, { now: NOW, windowDays: 30, project: "p1" });
  assert.equal(status.sourceQuality.external, 1);
  assert.equal(status.sourceQuality.self, 1);
  assert.equal(status.sourceQuality.cardsWithCriteria, 1);
  assert.equal(status.sourceQuality.total, 2);
});
