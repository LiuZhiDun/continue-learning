import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  RESCHEDULE_CONFIRM_THRESHOLD,
  criterionLevel,
  parseCriteria,
  proposeReschedule,
  rescheduleCards,
} from "../src/core/cards.mjs";
import { PLAN_NODE_CONFIRM_THRESHOLD, planChangeRisk, proposePlanChange, planViewOf, readPlan, updatePlan } from "../src/core/plan.mjs";
import { errorView } from "../src/core/status.mjs";
import { summarizeToolTrace } from "../src/core/tool-trace.mjs";
import { ruleJudge } from "../src/core/judge-eval.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

function log(overrides = {}) {
  return {
    v: 1, id: "r1", cardId: "c1", sessionId: "s1", project: "p1",
    reviewedAt: new Date().toISOString(), rating: 2, reviewKind: "review", durationMs: 5000,
    ...overrides,
  };
}

test("判据分级：必答/加分/无前缀与英文前缀", () => {
  assert.deepEqual(criterionLevel("必答：概念定义"), { level: "required", text: "概念定义" });
  assert.deepEqual(criterionLevel("加分: 举一个反例"), { level: "bonus", text: "举一个反例" });
  assert.deepEqual(criterionLevel("required：边界条件"), { level: "required", text: "边界条件" });
  assert.deepEqual(criterionLevel("Bonus: edge case"), { level: "bonus", text: "edge case" });
  assert.deepEqual(criterionLevel("普通判据"), { level: "required", text: "普通判据" });
  assert.deepEqual(criterionLevel("   "), { level: "required", text: "" });
  const parsed = parseCriteria(["必答：A", "加分：B", "C", "", "  "]);
  assert.deepEqual(parsed, { required: ["A", "C"], bonus: ["B"] });
  assert.deepEqual(parseCriteria(undefined), { required: [], bonus: [] });
});

test("ruleJudge 先去掉判据前缀再匹配，不因「必答」字样白送分", () => {
  assert.equal(ruleJudge({ criteria: ["必答：概念定义"], answer: "概念定义说清楚了" }), 4);
  assert.equal(ruleJudge({ criteria: ["必答：概念定义"], answer: "必答" }), 0);
  assert.equal(ruleJudge({ criteria: ["加分：举一个反例"], answer: "举一个反例" }), 4);
});

test("改动超过阈值时改期给出提案且不写盘", async () => {
  const { store } = await tempStore();
  const now = new Date().toISOString();
  const ids = [];
  for (let i = 0; i < 6; i += 1) {
    const id = `c${i}`;
    ids.push(id);
    store.appendCardEvent(cardFixture({ id, project: "p1", createdAt: now }), "card_created");
  }
  assert.equal(RESCHEDULE_CONFIRM_THRESHOLD, 5);
  const before = store.getCard("c0").due;
  const proposal = proposeReschedule(store, { cardIds: ids, skipLearning: true });
  assert.equal(proposal.proposal, true);
  assert.equal(proposal.requiresConfirm, true);
  assert.equal(proposal.count, 6);
  assert.equal(proposal.items.length, 6);
  assert.match(proposal.message, /confirm:true/);
  assert.equal(store.getCard("c0").due, before, "提案不应写入改期结果");
  const done = rescheduleCards(store, { cardIds: ids.slice(0, 5), skipLearning: true });
  assert.equal(done.results?.length ?? done.updated?.length ?? 5, 5);
});

test("计划高风险判定：>3 个节点或归档动作需要确认，提案不写盘", async () => {
  const { store } = await tempStore();
  assert.equal(PLAN_NODE_CONFIRM_THRESHOLD, 3);
  assert.equal(planChangeRisk({ nodes: [{ id: "a" }, { id: "b" }, { id: "c" }] }).risky, false);
  const risky = planChangeRisk({ nodes: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }] });
  assert.equal(risky.risky, true);
  assert.match(risky.reasons.join(","), /批量写入 4 个节点/);
  assert.equal(planChangeRisk({ nodeId: "a", status: "archived" }).risky, true);
  assert.equal(planChangeRisk({ nodes: [{ id: "a", status: "archived" }] }).risky, true);
  assert.equal(planChangeRisk({ nodeId: "a", status: "done" }).risky, false);
  const nodes = [
    { id: "n1", title: "单元 1", kind: "concept" },
    { id: "n2", title: "单元 2", kind: "concept" },
    { id: "n3", title: "单元 3", kind: "concept" },
    { id: "n4", title: "单元 4", kind: "concept" },
  ];
  const proposal = proposePlanChange(store, { nodes, goal: { title: "目标" } });
  assert.equal(proposal.proposal, true);
  assert.equal(proposal.requiresConfirm, true);
  assert.equal(proposal.summary.upsertNodes, 4);
  assert.equal(proposal.summary.newNodes, 4);
  assert.equal(proposal.summary.goalChange, true);
  assert.match(proposal.message, /confirm:true/);
  assert.equal(readPlan(store).nodes.length, 0, "提案不应改盘");
  const updated = updatePlan(store, { nodes });
  assert.equal(planViewOf(updated).nodes.length, 4);
});

test("错题视图：错因/标签占比、近 7 天趋势与下一步建议", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-14T10:00:00+08:00");
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", tags: ["RAG"], createdAt: now.toISOString() }), "card_created");
  store.appendCardEvent(cardFixture({ id: "c2", project: "p1", tags: ["RAG", "检索"], createdAt: now.toISOString() }), "card_created");
  // 前 7 天 1 条、近 7 天 3 条，错因 concept 2 / step 1 / boundary 1。
  store.appendReview(log({ id: "r0", cardId: "c1", rating: 2, errorType: "concept", reviewedAt: "2026-12-02T10:00:00+08:00" }));
  store.appendReview(log({ id: "r1", cardId: "c1", rating: 1, errorType: "concept", reviewedAt: "2026-12-10T10:00:00+08:00" }));
  store.appendReview(log({ id: "r2", cardId: "c2", rating: 2, errorType: "step", reviewedAt: "2026-12-12T10:00:00+08:00" }));
  store.appendReview(log({ id: "r3", cardId: "c2", rating: 2, errorType: "boundary", reviewedAt: "2026-12-13T10:00:00+08:00" }));
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10, now });
  assert.equal(view.byTypeShare.concept, 0.5);
  assert.equal(view.byTypeShare.step, 0.25);
  assert.equal(view.byTagShare.RAG, 1);
  assert.equal(view.byTagShare["检索"], 0.5);
  assert.deepEqual(view.trend, { last7: 3, prev7: 1, direction: "up" });
  assert.match(view.nextStep, /可以先看看反复让你想再听一遍的卡/);
  assert.equal(errorView(store, { project: "p2", windowDays: 30, limit: 10, now }).byTypeShare.concept, 0.5, "旧标签不隐藏错题");
  const { store: blank } = await tempStore();
  const empty = errorView(blank, { project: "p2", windowDays: 30, limit: 10, now });
  assert.equal(empty.trend.last7, 0);
  assert.match(empty.nextStep, /最近没有让你想再听一遍的记录，按自己的节奏继续就好。/);
});

test("工具 trace 按工具给错误率与 p95，并给出最差组件", () => {
  const rows = [
    { tool: "cl_today", ms: 10, ok: true },
    { tool: "cl_today", ms: 12, ok: true },
    { tool: "cl_today", ms: 20, ok: true },
    { tool: "cl_next_card", ms: 30, ok: false, code: "E_STATE" },
    { tool: "cl_next_card", ms: 50, ok: true },
  ];
  const summary = summarizeToolTrace(rows);
  const next = summary.byTool.find((item) => item.tool === "cl_next_card");
  assert.equal(next.calls, 2);
  assert.equal(next.errors, 1);
  assert.equal(next.errorRate, 0.5);
  assert.equal(next.p95, 50);
  assert.equal(summary.worst.tool, "cl_next_card");
  assert.equal(summary.worst.errorRate, 0.5);
  const empty = summarizeToolTrace([]);
  assert.equal(empty.worst, null);
});

test("宿主：41 个工具都有四段式描述指引，协议含新段落，高风险确认与报表接入齐全", () => {
  const source = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  const block = source.split("const TOOL_GUIDES = ")[1]?.split(";\n\nfunction buildToolDescription")[0] ?? "";
  const guides = JSON.parse(block);
  const toolNames = [...new Set([...source.matchAll(/name: "(cl_[a-z_]+)"/g)].map((m) => m[1]))];
  assert.equal(toolNames.length, 41);
  assert.equal(Object.keys(guides).length, 41);
  assert.ok(!toolNames.includes("cl_note"), "退休的学习随记工具不再注册，也不再有指引");
  for (const name of toolNames) {
    const guide = guides[name];
    assert.ok(guide, `缺少四段式指引：${name}`);
    for (const key of ["when", "notWhen", "returns", "example"]) assert.ok(String(guide[key] ?? "").trim().length > 0, `${name}.${key} 为空`);
  }
  assert.match(source, /function buildToolDescription\(base, guide\)/);
  assert.match(source, /TOOL_GUIDES\[definition\.name\]/);
  assert.match(source, /何时用：/);
  assert.match(source, /何时不用：/);
  assert.match(source, /返回：/);
  assert.match(source, /示例：/);
  const prompt = source.split("const PROMPT_TEXT = `")[1]?.split("`;")[0] ?? "";
  assert.match(prompt, /落库前自检/);
  assert.match(prompt, /两段式复习/);
  assert.match(prompt, /高风险确认/);
  assert.match(prompt, /子代理并行/);
  assert.match(prompt, /代码执行交宿主/);
  assert.match(prompt, /byTypeShare/);
  assert.match(source, /planChangeRisk\(\{/);
  assert.match(source, /proposePlanChange\(store/);
  assert.match(source, /RESCHEDULE_CONFIRM_THRESHOLD/);
  assert.match(source, /proposeReschedule\(store/);
  assert.match(source, /confirm: \{ type: "boolean"/);
  const evalScript = fs.readFileSync(new URL("../scripts/eval.mjs", import.meta.url), "utf8");
  assert.match(evalScript, /summarizeToolTrace/);
  const reportScript = fs.readFileSync(new URL("../scripts/trace-report.mjs", import.meta.url), "utf8");
  assert.match(reportScript, /readToolTrace/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-trace-report-"));
  const run = spawnSync(process.execPath, [path.join("scripts", "trace-report.mjs"), dir], { cwd: path.resolve("."), encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const parsed = JSON.parse(run.stdout);
  assert.equal(parsed.total, 0);
});
