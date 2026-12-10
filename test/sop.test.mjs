import test from "node:test";
import assert from "node:assert/strict";
import { loopProgress, loopSentence, LOOP_STAGES } from "../src/core/sop.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { addCards } from "../src/core/cards.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { draftPage } from "../src/core/pages.mjs";
import { tempStore } from "./helpers.mjs";

const NOW = new Date("2026-12-10T20:00:00+08:00");

test("SOP 自检：空工作区停在目标", async () => {
  const { store } = await tempStore();
  const progress = loopProgress(store, { project: "p", now: NOW });
  assert.equal(progress.stages.length, LOOP_STAGES.length);
  assert.equal(progress.next.id, "goal");
  assert.equal(progress.complete, false);
  assert.match(loopSentence(progress), /设定目标/);
});

test("SOP 自检：走完的步骤标记完成，下一步随进度推进", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "goals", value: { title: "Agent 入门", outcome: "能讲清循环", weeklyMinutes: 150, scope: "p" } });
  addCards(store, {
    project: "p",
    cards: [{ front: "Q1?", back: "A1", source: { kind: "note", ref: "n1.md", title: "n1" } }],
  });
  const sessions = new Sessions({ store, now: () => NOW });
  const s = sessions.create({ mode: "standard", project: "p" });
  const first = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 4 });
  sessions.finish({ sessionId: s.sessionId });
  draftPage(store, { title: "概念页", slug: "concept", body: "正文", project: "p" });

  const progress = loopProgress(store, { project: "p", now: NOW });
  const byId = Object.fromEntries(progress.stages.map((stage) => [stage.id, stage.done]));
  assert.equal(byId.goal, true);
  assert.equal(byId.learn, true);
  assert.equal(byId.review, true);
  assert.equal(byId.finish, true);
  assert.equal(byId.sediment, true);
  assert.equal(byId.diagnose, false);
  assert.equal(progress.next.id, "diagnose");
  assert.equal(progress.counts.cards, 1);
  assert.equal(progress.counts.reviews, 1);
});
