import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";
import { addCards, evidenceTier, cardView } from "../src/core/cards.mjs";
import { coachStatus } from "../src/core/status.mjs";

const NOW = new Date("2026-12-12T10:00:00+08:00");

async function freshStore() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-evidence-"));
  return openStore(dir, { fsync: false, now: () => NOW });
}

test("外部事实来源缺 criteria 直接拒绝（E_VALIDATE）", async () => {
  const store = await freshStore();
  assert.throws(
    () => addCards(store, { project: "p", cards: [{ front: "网上的说法", source: { kind: "web", ref: "https://e.com/a", title: "A" } }] }),
    (error) => error.code === "E_VALIDATE",
  );
});

test("evidence 至少要有 url 或 quote", async () => {
  const store = await freshStore();
  assert.throws(
    () => addCards(store, {
      project: "p",
      cards: [{ front: "Q", criteria: ["能说出 X"], evidence: {}, source: { kind: "web", ref: "https://e.com/a", title: "A" } }],
    }),
    (error) => error.code === "E_VALIDATE",
  );
});

test("证据强度三档：self / external-unverified / external-verified", async () => {
  const store = await freshStore();
  const selfBatch = addCards(store, { project: "p", cards: [{ front: "自评卡", source: { kind: "self" } }] });
  const bare = addCards(store, {
    project: "p",
    cards: [{ front: "只有链接的卡", criteria: ["能说出 Y"], source: { kind: "web", ref: "https://e.com/b", title: "B" } }],
  });
  const verified = addCards(store, {
    project: "p",
    cards: [{
      front: "带引文的卡",
      criteria: ["能说出 Z"],
      evidence: { url: "https://e.com/c", quote: "原文引文", fetchedAt: "2026-12-12T10:00:00+08:00" },
      source: { kind: "web", ref: "https://e.com/c", title: "C" },
    }],
  });
  const byId = (id) => store.getCard(id);
  assert.equal(evidenceTier(byId(selfBatch.created[0])), "self");
  assert.equal(evidenceTier(byId(bare.created[0])), "external-unverified");
  assert.equal(evidenceTier(byId(verified.created[0])), "external-verified");
  const view = cardView(byId(verified.created[0]));
  assert.equal(view.sourceTier, "external-verified");
  assert.equal(view.evidence.quote, "原文引文");
});

test("本地来源算 local：不再误报「外部来源缺证据」（BUG-78）", async () => {
  const store = await freshStore();
  const res = await addCards(store, { project: "p1", cards: [{ front: "本地笔记卡", source: { kind: "note", ref: "notes/a.md", title: "a" } }] });
  const card = store.cards.get(res.created[0]);
  assert.equal(evidenceTier(card), "local");
  const issues = (res.warnings ?? []).flatMap((w) => w.issues).join(" ");
  assert.ok(!issues.includes("外部来源缺证据"), "本地来源不应提示外部证据缺失");
});

test("coachStatus 的 sourceQuality 分出 verified/unverified", async () => {
  const store = await freshStore();
  addCards(store, {
    project: "p",
    cards: [{
      front: "有证据",
      criteria: ["能说出 A"],
      evidence: { url: "https://e.com/d", quote: "引文" },
      source: { kind: "web", ref: "https://e.com/d", title: "D" },
    }],
  });
  addCards(store, { project: "p", cards: [{ front: "没证据", criteria: ["能说出 B"], source: { kind: "web", ref: "https://e.com/e", title: "E" } }] });
  const status = coachStatus(store, { now: NOW, project: "p" });
  assert.equal(status.sourceQuality.external, 2);
  assert.equal(status.sourceQuality.externalVerified, 1);
  assert.equal(status.sourceQuality.externalUnverified, 1);
});
