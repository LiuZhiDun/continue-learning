import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runOfflineSuite, evaluateRecall } from "../src/core/eval-offline.mjs";
import { parseCriteria } from "../src/core/cards.mjs";
import { addCards } from "../src/core/cards.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { errorView } from "../src/core/status.mjs";
import { cardFixture, tempStore, NOW, DAY } from "./helpers.mjs";

const recallSet = JSON.parse(fs.readFileSync(new URL("./fixtures/recall-set.json", import.meta.url), "utf8"));
const judgeSamples = fs
  .readFileSync(new URL("./fixtures/judge-set.jsonl", import.meta.url), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));

test("检索黄金集离线评测：hybrid/bm25 达到门槛", () => {
  for (const mode of ["hybrid", "bm25"]) {
    const recall = evaluateRecall({ docs: recallSet.docs, queries: recallSet.queries, mode, k: 3 });
    assert.equal(recall.queries, 6);
    assert.ok(recall.recallAtK >= 0.8, `${mode} recall@3=${recall.recallAtK}`);
    assert.ok(recall.mrrAtK >= 0.5, `${mode} mrr@3=${recall.mrrAtK}`);
    assert.ok(recall.ndcgAtK > 0);
    assert.equal(recall.perQuery[0].hitAtK, true);
  }
});

test("离线综合评测返回门槛检查结果并可重复运行", () => {
  const report = runOfflineSuite({ docs: recallSet.docs, queries: recallSet.queries, judgeSamples });
  assert.equal(report.ok, true);
  assert.ok(report.checks.length >= 3);
  assert.ok(report.checks.every((check) => check.ok));
  assert.ok(report.judge.kappa >= 0.6);
  const again = runOfflineSuite({ docs: recallSet.docs, queries: recallSet.queries, judgeSamples });
  assert.equal(again.ok, true);
});

test("离线场景：建卡（含必答/加分判据）→ 开轮 → 出题 → 评分 → 错题反思，全程不联网", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", project: "demo-project", front: "什么是 RAG？", criteria: ["必答：检索增强", "加分：举例"], createdAt: new Date(NOW.getTime() - DAY).toISOString() }), "card_created");
  const added = addCards(store, {
    project: "demo-project",
    cards: [
      {
        front: "工具调用如何回流？",
        back: "结果进入下一轮上下文",
        criteria: ["必答：结果回流", "加分：纠正下一轮"],
        source: { kind: "note", ref: "notes/a.md", title: "笔记 A" },
      },
    ],
  });
  assert.equal(added.warnings.length, 0);
  assert.equal(added.created.length, 1);
  const createdCard = store.getCard(added.created[0]);
  assert.deepEqual(parseCriteria(createdCard.criteria), { required: ["结果回流"], bonus: ["纠正下一轮"] });
  const sessions = new Sessions({ store, now: () => NOW });
  const started = sessions.create({ mode: "standard", project: "demo-project" });
  assert.ok(started.sessionId);
  const next = sessions.next({ sessionId: started.sessionId });
  assert.ok(next.card?.cardId);
  const reviewed = sessions.review({ sessionId: started.sessionId, cardId: next.card.cardId, rating: 1, errorType: "concept", answerSummary: "没答出回流" });
  assert.ok(reviewed.nextDue);
  const view = errorView(store, { project: "demo-project", windowDays: 30, limit: 10, now: NOW });
  assert.equal(view.total, 1);
  assert.equal(view.byTypeShare.concept, 1);
  assert.equal(view.trend.last7 >= 1, true);
  assert.ok(view.nextStep.length > 0);
  const finished = sessions.finish({ sessionId: started.sessionId });
  assert.equal(typeof finished, "object");
  assert.equal(sessions.get(started.sessionId).state, "completed");
});
