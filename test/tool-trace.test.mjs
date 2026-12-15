import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { appendToolTrace, readToolTrace, summarizeToolTrace } from "../src/core/tool-trace.mjs";

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "cl-trace-"));
}

test("trace 追加与读取，坏行跳过", () => {
  const dir = tempDir();
  appendToolTrace(dir, { tool: "cl_today", ms: 12, ok: true });
  appendToolTrace(dir, { tool: "cl_next_card", ms: 40, ok: false, code: "E_STATE", error: "没有进行中的会话" });
  fs.appendFileSync(path.join(dir, "runtime", "tool-trace.jsonl"), "not json\n");
  const rows = readToolTrace(dir, { limit: 10 });
  assert.equal(rows.length, 2);
  assert.equal(rows[1].code, "E_STATE");
});

test("汇总给出错误率、p95 与错误码分布", () => {
  const rows = [
    { tool: "a", ms: 10, ok: true },
    { tool: "a", ms: 20, ok: false, code: "E_VALIDATE" },
    { tool: "b", ms: 30, ok: true },
    { tool: "b", ms: 40, ok: false, code: "E_VALIDATE" },
  ];
  const summary = summarizeToolTrace(rows);
  assert.equal(summary.total, 4);
  assert.equal(summary.errors, 2);
  assert.equal(summary.errorRate, 0.5);
  assert.equal(summary.p95, 40);
  assert.equal(summary.byCode[0].code, "E_VALIDATE");
  assert.equal(summary.byTool[0].calls, 2);
  assert.equal(summary.recentErrors.length, 2);
});

test("空 trace 汇总不报错", () => {
  const summary = summarizeToolTrace([]);
  assert.equal(summary.total, 0);
  assert.equal(summary.errorRate, 0);
  assert.equal(summary.p95, 0);
});


test("按工具错误率与 p95、最差组件", () => {
  const summary = summarizeToolTrace([
    { tool: "a", ms: 10, ok: true },
    { tool: "a", ms: 20, ok: true },
    { tool: "b", ms: 30, ok: false, code: "E_STATE" },
    { tool: "b", ms: 40, ok: true },
  ]);
  const b = summary.byTool.find((item) => item.tool === "b");
  assert.equal(b.errorRate, 0.5);
  assert.equal(b.p95, 40);
  assert.equal(summary.worst.tool, "b");
});
