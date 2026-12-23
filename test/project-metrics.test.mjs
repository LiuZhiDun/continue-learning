import test from "node:test";
import assert from "node:assert/strict";
import { addCards } from "../src/core/cards.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { buildToday } from "../src/core/today.mjs";
import { buildQueue } from "../src/core/queue.mjs";
import { buildStageReview } from "../src/core/stage.mjs";
import { tempStore } from "./helpers.mjs";

const NOW = new Date("2026-12-23T16:00:00+08:00");

test("项目口径：别的项目的回忆不占今日已复习、每日上限或阶段回顾", async () => {
  const { store } = await tempStore();
  store.config = { ...store.config, dailyCap: 3, dayStartHour: 0 };
  for (const project of ["p", "q"]) {
    addCards(store, { project, cards: [
      { front: `${project} Q1?`, back: "A1", source: { kind: "note", ref: "n1.md", title: "n1" } },
      { front: `${project} Q2?`, back: "A2", source: { kind: "note", ref: "n2.md", title: "n2" } },
    ] });
    const sessions = new Sessions({ store, now: () => NOW });
    const s = sessions.create({ mode: "standard", project });
    for (let i = 0; i < 2; i++) {
      const card = sessions.next({ sessionId: s.sessionId }).card;
      sessions.review({ sessionId: s.sessionId, cardId: card.cardId, rating: 4 });
    }
  }
  const pToday = buildToday(store, { project: "p", now: NOW });
  assert.equal(pToday.reviewedToday, 2, "今天屏只计当前项目已记录的回忆次数");
  assert.equal(pToday.reviewedCardsToday, 2, "当前项目首轮两张都回忆过");
  const pQueue = buildQueue(store, { project: "p", now: NOW });
  assert.equal(pQueue.capped, false, "别的项目的 2 次不占本项目每日上限");
  const pStage = buildStageReview(store, { project: "p", now: NOW });
  assert.equal(pStage.reviewedEvents, 2, "阶段回顾只计本项目窗口内记录");
  assert.equal(pStage.reviewed, 2, "阶段回顾按本项目去重卡数计");
});
