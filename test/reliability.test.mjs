import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { appendToolTrace, readToolTrace } from "../src/core/tool-trace.mjs";
import { searchDocs } from "../src/core/retrieval.mjs";
import { buildContextBrief } from "../src/core/context-brief.mjs";
import { cohenKappa } from "../src/core/judge-eval.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

test("trace 写入失败不抛错（旁路不影响工具）", () => {
  assert.doesNotThrow(() => appendToolTrace("/dev/null/not-a-dir\u0000bad", { tool: "x", ms: 1, ok: true }));
});

test("trace 坏行跳过，不拖垮读取", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-trace-corrupt-"));
  appendToolTrace(dir, { tool: "a", ms: 1, ok: true });
  fs.appendFileSync(path.join(dir, "runtime", "tool-trace.jsonl"), "{oops\n");
  const rows = readToolTrace(dir);
  assert.equal(rows.length, 1);
});

test("检索对空文档、空文本、超长文本都稳定", () => {
  const docs = [
    { id: "a", text: "" },
    { id: "b", text: "x".repeat(5000) },
    { id: "c", text: "Agent 工具 反馈" },
  ];
  const hits = searchDocs({ docs, query: "工具反馈", limit: 5 });
  assert.ok(Array.isArray(hits));
  assert.equal(searchDocs({ docs: [], query: "x" }).length, 0);
});

test("空库快照也能生成，不抛错", async () => {
  const { store } = await tempStore();
  const brief = buildContextBrief(store, { now: new Date() });
  assert.ok(brief.text.length > 0);
  assert.ok(brief.text.length <= 300);
});

test("同一会话重复评分被状态机拒绝（幂等保护）", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1" }), "card_created");
  const sessions = new Sessions({ store, now: () => new Date() });
  const s = sessions.create({ mode: "deep", project: "p1" });
  const next = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: next.card.cardId, rating: 3 });
  assert.throws(() => sessions.review({ sessionId: s.sessionId, cardId: next.card.cardId, rating: 4 }), /E_STATE|当前/);
});

test("κ 对非法输入不产生 NaN", () => {
  const result = cohenKappa([[Number.NaN, 1], [2, Number.NaN], [3, 3]]);
  assert.equal(result.n, 1);
  assert.equal(result.kappa, 1);
});
