import test from "node:test";
import assert from "node:assert/strict";
import { addReading, draftPage, getPage, pageHealth, reviewPage } from "../src/core/pages.mjs";
import { addCards } from "../src/core/cards.mjs";
import { weeklySummary } from "../src/core/status.mjs";
import { tempStore } from "./helpers.mjs";

test("健康检查：孤儿页、断链、没挂页的卡", async () => {
  const { store } = await tempStore();
  const a = draftPage(store, { title: "A", slug: "a", project: "p1", body: "见 [[b]] 与 [[missing]]" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  const c = draftPage(store, { title: "C", slug: "c", project: "p1", body: "孤立页" });
  reviewPage(store, { id: c.id, action: "publish", confirm: true });
  addCards(store, { project: "p1", cards: [{ front: "孤立卡", back: "x", source: { kind: "self", ref: "test", title: "test" } }] });

  const health = pageHealth(store, { project: "p1" });
  assert.equal(health.totals.orphanPages, 2); // A 与 C 都没有反链、没有卡
  assert.equal(health.totals.brokenLinks, 2); // b 与 missing 都未解析
  assert.equal(health.totals.orphanCards, 1);
  assert.equal(health.orphanCards[0].front, "孤立卡");
});

test("健康检查：卡挂了页就不算孤儿卡", async () => {
  const { store } = await tempStore();
  const cardId = addCards(store, { project: "p1", cards: [{ front: "Q", back: "A", source: { kind: "self", ref: "test", title: "test" } }] }).created[0];
  const page = draftPage(store, { title: "P", slug: "p", project: "p1", body: "x", cardIds: [cardId] });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const health = pageHealth(store, { project: "p1" });
  assert.equal(health.totals.orphanCards, 0);
  assert.equal(health.totals.orphanPages, 0);
});

test("增量阅读：追加成草稿，保留已发布正文", async () => {
  const { store } = await tempStore();
  const page = draftPage(store, { title: "RAG", slug: "rag-notes", project: "p1", body: "第一段" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });

  const first = addReading(store, { id: page.id, excerpt: "检索增强生成 = 检索 + 生成", source: "intro.md#L3" });
  assert.equal(first.status, "draft");
  getPage(store, { id: page.id });
  reviewPage(store, { id: first.id, action: "publish", confirm: true });

  const second = addReading(store, { id: page.id, excerpt: "召回率是检索侧指标" });
  const draft = getPage(store, { id: second.id });
  assert.equal(draft.status, "draft");
  assert.match(draft.body, /第一段/);
  assert.match(draft.body, /检索增强生成/);
  assert.match(draft.body, /召回率是检索侧指标/);

  const health = pageHealth(store, { project: "p1" });
  assert.equal(health.totals.drafts, 1);
});

test("增量阅读：页面不存在时新建草稿", async () => {
  const { store } = await tempStore();
  const saved = addReading(store, { title: "读书笔记", project: "p1", excerpt: "第一行\n第二行", source: "book.pdf#p12" });
  assert.equal(saved.status, "draft");
  const page = getPage(store, { id: saved.id });
  assert.match(page.body, /> 第一行/);
  assert.match(page.body, /> 第二行/);
  assert.match(page.body, /book\.pdf#p12/);
});

test("周报带待整理计数", async () => {
  const { store } = await tempStore();
  const page = draftPage(store, { title: "C", slug: "c", project: "p1", body: "孤立页" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const weekly = weeklySummary(store, { now: new Date(), project: "p1" });
  assert.equal(weekly.maintenance.orphanPages, 1);
  assert.equal(typeof weekly.maintenance.brokenLinks, "number");
});
