import test from "node:test";
import assert from "node:assert/strict";
import { addCards } from "../src/core/cards.mjs";
import { buildToday } from "../src/core/today.mjs";
import { buildQueue } from "../src/core/queue.mjs";
import { buildStageReview } from "../src/core/stage.mjs";
import { tempStore } from "./helpers.mjs";

const NOW = new Date("2026-12-23T16:00:00+08:00");

test("单工作区口径：所有旧来源的回忆都计入今日已复习、每日上限与阶段回顾", async () => {
  const { store } = await tempStore();
  store.config = { ...store.config, dailyCap: 3, dayStartHour: 0 };
  for (const project of ["p", "q"]) {
    addCards(store, { project, cards: [
      { front: `${project} Q1?`, back: "A1", source: { kind: "note", ref: "n1.md", title: "n1" } },
      { front: `${project} Q2?`, back: "A2", source: { kind: "note", ref: "n2.md", title: "n2" } },
    ] });
  }
  // 旧来源复习记录原样保留；读取不按这些历史标签隐藏或隔离。
  const ids = store.listCards().slice(0, 2).map((card) => card.id);
  for (const [i, project] of ["p", "p", "q", "q"].entries()) {
    store.appendReview({ id: `review-${i}`, cardId: ids[i % 2], project, reviewedAt: NOW.toISOString(), rating: 3 });
  }
  const pToday = buildToday(store, { project: "p", now: NOW });
  assert.equal(pToday.reviewedToday, 4, "两个旧来源共 4 次都属于同一工作区");
  assert.equal(pToday.reviewedCardsToday, 2, "按卡去重为 2 张");
  const pQueue = buildQueue(store, { project: "p", now: NOW });
  assert.equal(pQueue.capped, true, "4 次已达到 dailyCap=3，旧标签不能绕过每日上限");
  const pStage = buildStageReview(store, { project: "p", now: NOW });
  assert.equal(pStage.reviewedEvents, 4, "阶段回顾计整个工作区窗口内记录");
  assert.equal(pStage.reviewed, 2, "阶段回顾去重卡数仍为 2");
});
