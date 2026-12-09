import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/core/store.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

test("建卡与复习落盘，重载后可重放", async () => {
  const { dir, store } = await tempStore();
  const card = cardFixture({ id: "c1", state: "new", due: new Date().toISOString() });
  store.appendCardEvent(card, "card_created");
  store.appendReview({
    v: 1,
    id: "r1",
    cardId: "c1",
    sessionId: "s1",
    project: "p1",
    reviewedAt: new Date().toISOString(),
    rating: 3,
    reviewKind: "learn",
    durationMs: 5000,
    dayStartHour: 4,
    answerSummary: "对了",
    source: card.source,
  });

  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.listCards().length, 1);
  assert.equal(reloaded.reviews.length, 1);
  assert.equal(reloaded.cardReviews("c1").length, 1);
});

test("重复事件按 id+at 幂等", async () => {
  const { dir, store } = await tempStore();
  const card = cardFixture({ id: "c1" });
  store.appendCardEvent(card, "card_created");
  store.appendCardEvent(card, "card_created");
  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.listCards().length, 1);
});

test("readOnly 时拒绝写入", async () => {
  const { store } = await tempStore();
  store.config.readOnly = true;
  assert.throws(() => store.appendNote("x"), /只读/);
});

test("笔记追加", async () => {
  const { store } = await tempStore();
  const target = store.appendNote("今天想通了闭包");
  const { readFile } = await import("node:fs/promises");
  const body = await readFile(target, "utf8");
  assert.match(body, /闭包/);
});
