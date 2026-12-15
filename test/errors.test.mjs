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

test("错题视图：recent 带完整卡片内容供 UI 展开（题面/答案/判据/来源/判分理由）", async () => {
  const { store } = await tempStore();
  const now = new Date().toISOString();
  const source = { kind: "web", ref: "https://example.test/a", title: "文章" };
  const evidence = { url: "https://example.test/a", quote: "原文引文", fetchedAt: now };
  store.appendCardEvent(cardFixture({
    id: "c1", project: "p1", front: "问题", back: "完整答案", criteria: ["要点一", "要点二"], tags: ["RAG"], source, evidence, createdAt: now,
  }), "card_created");
  store.appendReview(log({ id: "r1", cardId: "c1", rating: 1, errorType: "concept", criteriaHit: [0], criteriaTotal: 2, answerSummary: "漏了第二条" }));
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10 });
  const row = view.recent[0];
  assert.equal(row.back, "完整答案");
  assert.deepEqual(row.criteria, ["要点一", "要点二"]);
  assert.deepEqual(row.source, source);
  assert.equal(row.evidence.quote, "原文引文");
  assert.deepEqual(row.criteriaHit, [0]);
  assert.equal(row.criteriaTotal, 2);
  assert.equal(row.answerSummary, "漏了第二条");
});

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

test("错题视图：project/ 前缀标签不算错因（BUG-81）", async () => {
  const { store } = await tempStore();
  const now = new Date().toISOString();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", tags: ["RAG", "project/p1"], createdAt: now }), "card_created");
  store.appendReview(log({ id: "r1", cardId: "c1", rating: 1, errorType: "concept" }));
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10 });
  assert.deepEqual(view.byTag, { RAG: 1 });
});

test("错题视图：按卡聚合次数与上次时间（UI 显示 ×n · 上次日期）", async () => {
  const { store } = await tempStore();
  const now = new Date().toISOString();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", createdAt: now }), "card_created");
  store.appendReview(log({ id: "r1", cardId: "c1", rating: 1, reviewedAt: "2026-12-10T10:00:00+08:00" }));
  store.appendReview(log({ id: "r2", cardId: "c1", rating: 2, reviewedAt: "2026-12-11T10:00:00+08:00" }));
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10, now: new Date("2026-12-12T00:00:00+08:00") });
  assert.equal(view.byCard.length, 1);
  assert.equal(view.byCard[0].cardId, "c1");
  assert.equal(view.byCard[0].count, 2);
  assert.equal(view.byCard[0].lastAt, "2026-12-11T10:00:00+08:00");
});

test("错题视图：同一张卡反复卡住给出改进建议（只读，不自动改卡）", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-12T00:00:00+08:00");
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", front: "卡 A", createdAt: now.toISOString() }), "card_created");
  store.appendCardEvent(cardFixture({ id: "c2", project: "p1", front: "卡 B", createdAt: now.toISOString() }), "card_created");
  store.appendReview(log({ id: "r1", cardId: "c1", rating: 1, project: "p1", reviewedAt: "2026-12-10T10:00:00+08:00" }));
  store.appendReview(log({ id: "r2", cardId: "c1", rating: 2, project: "p1", reviewedAt: "2026-12-11T10:00:00+08:00" }));
  store.appendReview(log({ id: "r3", cardId: "c2", rating: 1, project: "p1", reviewedAt: "2026-12-11T11:00:00+08:00" }));
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10, now });
  assert.equal(view.suggestions.length, 1);
  assert.equal(view.suggestions[0].cardId, "c1");
  assert.equal(view.suggestions[0].front, "卡 A");
  assert.equal(view.suggestions[0].count, 2);
  assert.match(view.suggestions[0].hint, /用户确认后再用 cl_add_cards 改卡/);
  assert.equal(store.cards.get("c1").front, "卡 A", "只读视图不应改卡");
});


test("错题视图：占比/趋势/下一步字段齐全且趋势按 7 天窗口计算", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-14T10:00:00+08:00");
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", tags: ["地图"], createdAt: now.toISOString() }), "card_created");
  store.appendReview(log({ id: "r1", cardId: "c1", project: "p1", rating: 1, errorType: "concept", reviewedAt: "2026-12-02T10:00:00+08:00" }));
  store.appendReview(log({ id: "r2", cardId: "c1", project: "p1", rating: 1, errorType: "concept", reviewedAt: "2026-12-10T10:00:00+08:00" }));
  store.appendReview(log({ id: "r3", cardId: "c1", project: "p1", rating: 2, errorType: "step", reviewedAt: "2026-12-12T10:00:00+08:00" }));
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10, now });
  assert.equal(view.byTypeShare.concept, 0.667);
  assert.equal(view.byTypeShare.step, 0.333);
  assert.equal(view.byTagShare["地图"], 1);
  assert.deepEqual(view.trend, { last7: 2, prev7: 1, direction: "up" });
  assert.match(view.nextStep, /先处理反复卡住的卡|优先补概念|占比最高的错因/);
});
