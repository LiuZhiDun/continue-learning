import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";
import { draftPage, exportPages, graphMermaid, mergeCandidates, reviewPage } from "../src/core/pages.mjs";
import { parseObsidianFlashcards } from "../src/core/obsidian.mjs";
import { weeklySummary } from "../src/core/status.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

function log(overrides = {}) {
  return {
    v: 1, id: "r1", cardId: "c1", sessionId: "s1", project: "p1",
    reviewedAt: new Date().toISOString(), rating: 3, reviewKind: "review", durationMs: 5000,
    ...overrides,
  };
}

test("周摘要：近 7 天统计与弱项标签", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", tags: ["RAG"], createdAt: new Date().toISOString() }), "card_created");
  store.appendReview(log({ id: "r1", rating: 1, cardId: "c1" }));
  store.appendReview(log({ id: "r2", rating: 2, cardId: "c1" }));
  const summary = weeklySummary(store, { project: "p1" });
  assert.equal(summary.totals.reviews, 2, "两条 review 日志都计入复习次数");
  assert.equal(summary.totals.cards, 1);
  assert.equal(summary.totals.weakReviews, 2);
  assert.equal(summary.weakTags[0].tag, "RAG");
});

test("趋势两维度：weeklySummary 拆开学习与复习（reviewKind=learn vs 其它，历史缺字段按复习）", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1" }), "card_created");
  store.appendCardEvent(cardFixture({ id: "c2", project: "p1" }), "card_created");
  store.appendReview(log({ id: "r1", cardId: "c1", rating: 3, reviewKind: "learn" }));
  store.appendReview(log({ id: "r2", cardId: "c2", rating: 2, reviewKind: "review" }));
  store.appendReview(log({ id: "r3", cardId: "c1", rating: 1, reviewKind: "relearn" }));
  const summary = weeklySummary(store, { project: "p1" });
  assert.equal(summary.totals.learnedReviews, 1, "reviewKind=learn 计入学习次数");
  assert.equal(summary.totals.learnedCards, 1, "学习维度去重卡数");
  assert.equal(summary.totals.reviews, 2, "复习/重学计入复习次数，不与学习混算");
  assert.equal(summary.totals.cards, 2, "复习维度去重卡数");
  assert.equal(summary.totals.allCards, 2, "涉及卡数仍为全部");
  const today = summary.days[summary.days.length - 1];
  assert.equal(today.learned, 1, "当天学习柱");
  assert.equal(today.reviewedOnly, 2, "当天复习柱");
  assert.equal(today.reviewed, 2, "原有 reviewed 字段保留");
});

test("合并候选：标题相似的两页", async () => {
  const { store } = await tempStore();
  const a = draftPage(store, { title: "RAG 离线建库", slug: "rag-offline", project: "p1", body: "x" });
  const b = draftPage(store, { title: "RAG 离线建库流程", slug: "rag-offline-flow", project: "p1", body: "y" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  reviewPage(store, { id: b.id, action: "publish", confirm: true });
  const pairs = mergeCandidates(store, {});
  assert.ok(pairs.length >= 1);
  assert.ok(pairs[0].score >= 0.5);
});

test("页面导出：知识包分桶、frontmatter、关联卡", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", front: "问题", project: "p1" }), "card_created");
  const page = draftPage(store, { title: "A", slug: "a", project: "p1", body: "正文", cardIds: ["c1"] });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-pages-"));
  const out = exportPages(store, { dir });
  assert.equal(out.pages, 1);
  const text = fs.readFileSync(path.join(dir, "10-knowledge", "a.md"), "utf8");
  assert.match(text, /title: "A"/);
  assert.match(text, /关联卡/);
  assert.throws(() => exportPages(store, { dir }), /E_VALIDATE/);
});

test("图谱：已解析实线、未解析虚线", async () => {
  const { store } = await tempStore();
  const a = draftPage(store, { title: "A", slug: "a", project: "p1", body: "见 [[b]] 和 [[missing]]" });
  const b = draftPage(store, { title: "B", slug: "b", project: "p1", body: "x" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  reviewPage(store, { id: b.id, action: "publish", confirm: true });
  const graph = graphMermaid(store, { project: "p1" });
  assert.match(graph.mermaid, /n_a --> n_b/);
  assert.match(graph.mermaid, /n_a -.-> n_missing/);
});

test("Obsidian 导入：:: 语法与 #flashcard", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-obs-"));
  fs.writeFileSync(path.join(dir, "note.md"), "# 笔记\n问题一::答案一\n\n#flashcard\n问题二\n答案二的第一行\n答案二的第二行\n");
  const result = parseObsidianFlashcards({ dir });
  assert.equal(result.candidates.length, 2);
  assert.equal(result.candidates[0].front, "问题一");
  assert.equal(result.candidates[1].front, "问题二");
  assert.match(result.candidates[1].back, /答案二的第一行/);
});

test("趋势：weeklySummary.totals.sessions 统计近 7 天已收尾会话轮数（BUG-148 回归）", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-17T20:00:00+08:00");
  const day = 86400000;
  store.appendSession({ id: "s1", project: "p1", state: "completed", finishedAt: new Date(now.getTime() - day).toISOString() });
  store.appendSession({ id: "s2", project: "p1", state: "completed", finishedAt: new Date(now.getTime() - 8 * day).toISOString() });
  store.appendSession({ id: "s3", project: "p1", state: "active", startedAt: new Date(now.getTime() - 1000).toISOString(), finishedAt: null });
  store.appendSession({ id: "s4", project: "p2", state: "completed", finishedAt: new Date(now.getTime() - 1000).toISOString() });
  assert.equal(weeklySummary(store, { project: "p1", now }).totals.sessions, 2, "整个工作区近 7 天已收尾轮数，不含进行中或窗口外会话");
  assert.equal(weeklySummary(store, { project: "p2", now }).totals.sessions, 2, "旧来源标签不裁剪周趋势");
  assert.equal(weeklySummary(store, { now }).totals.sessions, 2, "不带旧标签时同样统计整个工作区");
});
