import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/core/store.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

test("损坏的 JSONL 行被跳过并记警告，其余数据照常加载（X04）", async () => {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const { mkdtemp } = await import("node:fs/promises");
  const os = await import("node:os");
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-badjsonl-"));
  const store = await openStore(dir, { fsync: false });
  const good = cardFixture({ id: "good-1" });
  store.appendCardEvent(good, "card_created");
  await fs.appendFile(path.join(dir, "cards.jsonl"), '{"type":"card_created","data":' + "\n");
  const reopened = await openStore(dir, { fsync: false });
  assert.equal(reopened.cards.size, 1, "好行仍然加载");
  assert.ok(reopened.cards.has("good-1"));
  assert.ok(reopened.warnings.some((w) => w.code === "W_JSONL"), "坏行应记 W_JSONL 警告");
});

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

test("笔记解析：listNotes 读出时间、项目前缀与正文", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-15T09:00:00+08:00");
  store.now = () => now;
  store.appendNote("[project:p] 第一条");
  store.appendNote("无项目笔记");
  const notes = store.listNotes({ dayStartHour: 4 });
  assert.equal(notes.length, 2);
  assert.equal(notes[0].project, "p");
  assert.equal(notes[0].day, "2026-12-15");
  assert.equal(notes[0].text, "第一条");
  assert.equal(notes[1].project, null);
  assert.equal(notes[1].text, "无项目笔记");
});
