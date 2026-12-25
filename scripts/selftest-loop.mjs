// 学习闭环自测：不经过宿主，直接调用 core 模块走完七项记录 + 两个只读检查。
// 用于验收与回归；不写真实 ~/.continue-learning，全部落在临时目录。
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { buildDiagnosis } from "../src/core/diagnose.mjs";
import { updatePlan } from "../src/core/plan.mjs";
import { addCards } from "../src/core/cards.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { draftPage, pageHealth } from "../src/core/pages.mjs";
import { addIdea } from "../src/core/ideas.mjs";
import { buildStageReview, stageSentence } from "../src/core/stage.mjs";
import { loopProgress, loopSentence } from "../src/core/sop.mjs";

const PROJECT = "loop-selftest";
const NOW = new Date("2026-12-11T09:00:00+08:00");
const dir = await mkdtemp(path.join(os.tmpdir(), "cl-loop-"));
const store = await openStore(dir, { fsync: false });
const report = [];
const step = (name, fn) => {
  const value = fn();
  report.push(`${name}: ok${value ? ` — ${value}` : ""}`);
};

step("设定目标", () => {
  setConfigValue(store, { key: "goals", value: { title: "闭环自检", outcome: "九步都能走通", weeklyMinutes: 140, scope: PROJECT } });
  setConfigValue(store, { key: "guidance", value: "standard" });
});

step("诊断起点", () => {
  const result = buildDiagnosis(store, { phase: "beginner", focus: "学习闭环" });
  assert.equal(result.phaseLabel, "从零开始");
  return result.suggestion.length + " 条建议";
});

step("排计划", () => {
  updatePlan(store, { nodes: [{ title: "闭环是什么", kind: "concept" }, { title: "走一遍闭环", kind: "practice" }] });
});

step("学与复习", () => {
  addCards(store, {
    project: PROJECT,
    cards: [
      { front: "闭环第一步做什么？", back: "设定目标", source: { kind: "self", title: "自检" } },
      { front: "收尾要留下什么？", back: "一句话总结和一个 seed", source: { kind: "self", title: "自检" } },
    ],
  });
  const sessions = new Sessions({ store, now: () => NOW });
  const s = sessions.create({ mode: "standard", project: PROJECT });
  const first = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 4 });
  const second = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: second.card.cardId, rating: 2, errorType: "concept" });
  const done = sessions.finish({ sessionId: s.sessionId });
  return `本轮 ${done.reviewed} 张，seed「${done.seed.slice(0, 18)}…」`;
});

step("沉淀迭代", () => {
  draftPage(store, { title: "闭环自检页", slug: "loop-selftest", body: "九步走通的证据。", project: PROJECT });
  addIdea(store, { title: "闭环应该可自检", body: "用 cl_loop_check 回读数据面", project: PROJECT });
});

step("阶段回顾", () => {
  const review = buildStageReview(store, { project: PROJECT, now: NOW });
  assert.ok(review.reviewed >= 2);
  return stageSentence(review);
});

step("维护知识库", () => {
  pageHealth(store, { project: PROJECT, now: NOW });
});

const progress = loopProgress(store, { project: PROJECT, now: NOW });
for (const stage of progress.stages) {
  report.push(`  ${stage.readOnly ? "— 只读检查，可随时进行" : stage.done ? "✓" : "○"} ${stage.label}`);
}
assert.equal(progress.complete, true, "有真实学习记录的七项齐全后应完成");
assert.equal(progress.next, null, "只读检查不应成为未完成的下一步");
for (const id of ["stage", "maintain"]) {
  const stage = progress.stages.find((item) => item.id === id);
  assert.equal(stage.readOnly, true, `${id} 应标为只读检查`);
  assert.equal(stage.done, null, `${id} 不应被记为已完成`);
}
console.log(report.join("\n"));
console.log(`\n闭环自检通过：${loopSentence(progress)}`);
console.log(`临时状态目录：${dir}（可直接删除）`);
