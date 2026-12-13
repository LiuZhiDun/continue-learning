import test from "node:test";
import assert from "node:assert/strict";
import { errorView } from "../src/core/status.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

function log(overrides = {}) {
  return {
    v: 1, id: "r1", cardId: "c1", sessionId: "s1", project: "p1",
    reviewedAt: new Date().toISOString(), rating: 2, reviewKind: "review", durationMs: 5000,
    ...overrides,
  };
}

test("错题视图：按错因与标签分组，只保留低分", async () => {
  const { store } = await tempStore();
  const now = new Date().toISOString();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", tags: ["RAG", "检索"], createdAt: now }), "card_created");
  store.appendCardEvent(cardFixture({ id: "c2", project: "p1", tags: ["RAG"], createdAt: now }), "card_created");
  store.appendReview(log({ id: "r1", cardId: "c1", rating: 1, errorType: "concept", answerSummary: "分不清切块和索引" }));
  store.appendReview(log({ id: "r2", cardId: "c2", rating: 2, errorType: "step" }));
  store.appendReview(log({ id: "r3", cardId: "c2", rating: 4 }));
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10 });
  assert.equal(view.total, 2);
  assert.equal(view.byType.concept, 1);
  assert.equal(view.byType.step, 1);
  assert.equal(view.byTag.RAG, 2);
  assert.equal(view.recent[0].cardId, "c2");
  assert.equal(view.recent[1].answerSummary, "分不清切块和索引");
});

test("错题视图：project/ 前缀标签不算错因（D81）", async () => {
  const { store } = await tempStore();
  const now = new Date().toISOString();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", tags: ["RAG", "project/p1"], createdAt: now }), "card_created");
  store.appendReview(log({ id: "r1", cardId: "c1", rating: 1, errorType: "concept" }));
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10 });
  assert.deepEqual(view.byTag, { RAG: 1 });
});
