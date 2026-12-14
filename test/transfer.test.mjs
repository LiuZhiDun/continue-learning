import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { exportState, importState } from "../src/core/transfer.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

function review(overrides = {}) {
  return {
    v: 1, id: "r1", cardId: "c1", sessionId: "s1", project: "p1",
    reviewedAt: "2026-12-09T10:00:00+08:00", rating: 3, reviewKind: "learn", durationMs: 5000,
    ...overrides,
  };
}

test("导出 → 导入（预览/确认/去重）", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", updatedAt: "2026-12-09T10:00:00+08:00" }), "card_created");
  store.appendReview(review({ id: "r1" }));
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-export-"));
  const exported = exportState(store, dir);
  assert.equal(exported.manifest.counts.cards, 1);
  assert.equal(exported.manifest.counts.reviews, 1);

  const target = await tempStore();
  const preview = importState(target.store, dir);
  assert.equal(preview.cards.new, 1);
  assert.equal(preview.reviews.new, 1);
  assert.equal(target.store.listCards().length, 0);
  assert.throws(() => importState(target.store, dir, { dryRun: false }), /confirm/);

  const applied = importState(target.store, dir, { dryRun: false, confirm: true });
  assert.equal(applied.cards.new, 1);
  assert.ok(applied.backup.includes("import"));
  assert.equal(target.store.listCards().length, 1);
  assert.equal(target.store.reviews.length, 1);

  const again = importState(target.store, dir);
  assert.equal(again.cards.skipped, 1);
  assert.equal(again.reviews.new, 0);
});

test("同 id 取 updatedAt 较新者", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", updatedAt: "2026-12-09T12:00:00+08:00", front: "本地更新" }), "card_created");
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-export-"));
  const source = await tempStore();
  source.store.config.readOnly = false;
  source.store.appendCardEvent(cardFixture({ id: "c1", updatedAt: "2026-12-01T00:00:00+08:00", front: "旧包" }), "card_created");
  exportState(source.store, dir);
  const result = importState(store, dir);
  assert.equal(result.cards.skipped, 1);
  assert.equal(store.getCard("c1").front, "本地更新");
});

test("BUG-103 回归：导出到非空目录被拒，错误自带为什么/怎么办（不套用 E_STATE 的复习提示）", async () => {
  const { store } = await tempStore();
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-export-nonempty-"));
  const fs = await import("node:fs");
  fs.writeFileSync(path.join(dir, "keep.txt"), "x");
  assert.throws(() => exportState(store, dir), (error) => {
    assert.equal(error.code, "E_STATE");
    assert.ok(error.message.includes("导出目录必须为空"), "应说明是什么");
    assert.ok(error.message.includes("为什么："), "应自带为什么");
    assert.ok(error.message.includes("怎么办："), "应自带怎么办");
    assert.ok(!error.message.includes("先评分再取下一张"), "不应套用复习流程提示");
    return true;
  });
  assert.deepEqual(fs.readdirSync(dir), ["keep.txt"], "失败不写盘");
});
