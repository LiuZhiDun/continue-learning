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

test("学习随记 API 已退休；旧文件默认不进备份，只有显式留档才包含", async () => {
  const { store } = await tempStore();
  assert.equal(typeof store.appendNote, "undefined");
  assert.equal(typeof store.listNotes, "undefined");
  const fs = await import("node:fs");
  const path = await import("node:path");
  const legacy = path.join(store.dir, "learning_notes.md");
  fs.writeFileSync(legacy, "旧随记只用于清理留档\n");
  const regular = store.backup("manual");
  assert.ok(!fs.existsSync(path.join(regular, "learning_notes.md")), "普通备份不应重新携带已退休的随记文件");
  const archived = store.backup("retire-notes", { includeLegacyNotes: true });
  assert.equal(fs.readFileSync(path.join(archived, "learning_notes.md"), "utf8"), "旧随记只用于清理留档\n");
});
