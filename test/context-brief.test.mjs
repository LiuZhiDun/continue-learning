import test from "node:test";
import assert from "node:assert/strict";
import { buildContextBrief } from "../src/core/context-brief.mjs";
import { cardFixture, tempStore, NOW } from "./helpers.mjs";

test("上下文快照不超过 300 字且含当天安排与连续天数", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({
    id: "c1",
    project: "p1",
    front: "Agent 的运转循环是什么？",
    criteria: ["终止条件"],
  }), "card_created");
  store.appendReview({
    v: 1, id: "r1", cardId: "c1", sessionId: "s1", project: "p1",
    reviewedAt: NOW.toISOString(), rating: 3, reviewKind: "review", answerSummary: "说完整了",
  });
  const brief = buildContextBrief(store, { project: "p1", now: NOW });
  assert.ok(brief.text.length <= 300, `实际 ${brief.text.length} 字`);
  assert.match(brief.text, /今天/);
  assert.match(brief.text, /连续/);
  assert.ok(brief.parts.length >= 3);
  assert.equal(brief.truncated, false);
});

test("目标与下次动作会进快照", async () => {
  const { store } = await tempStore();
  store.config.goals = { title: "实测目标", scope: "p1", weeklyMinutes: 60, graceDays: 1, target: "2026-12-31" };
  store.saveConfig();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1" }), "card_created");
  const brief = buildContextBrief(store, { project: "p1", now: NOW });
  assert.match(brief.text, /实测目标/);
  assert.match(brief.text, /剩/);
});

test("快照里的新卡数量按可学数报（min 额度与库存），不虚报额度", async () => {
  const { store } = await tempStore();
  const emptyBrief = buildContextBrief(store, { project: "p1", now: NOW });
  assert.match(emptyBrief.text, /新卡可学 0 张/);
  store.appendCardEvent(cardFixture({ id: "n1", project: "p1", state: "new", due: NOW.toISOString() }), "card_created");
  const oneBrief = buildContextBrief(store, { project: "p1", now: NOW });
  assert.match(oneBrief.text, /新卡可学 1 张/);
});
