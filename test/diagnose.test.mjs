import test from "node:test";
import assert from "node:assert/strict";
import { buildDiagnosis, readDiagnosis, suggestPath, PHASES } from "../src/core/diagnose.mjs";
import { updatePlan } from "../src/core/plan.mjs";
import { tempStore } from "./helpers.mjs";

test("diagnose：三种起点给不同粒度路径", () => {
  assert.equal(suggestPath("beginner", "Agent").length, 4);
  assert.equal(suggestPath("some", "Agent").length, 3);
  assert.equal(suggestPath("solid", "Agent").length, 2);
  assert.match(suggestPath("beginner", "Agent")[0].title, /「Agent」/);
  assert.deepEqual(PHASES, ["beginner", "some", "solid"]);
});

test("diagnose：写入 plan.json 的 diagnosis 并可读回", async () => {
  const { store } = await tempStore();
  const result = buildDiagnosis(store, { phase: "some", focus: "Agent 工具调用", target: "能读懂调用链" });
  assert.equal(result.phaseLabel, "有点基础");
  assert.equal(result.suggestion.length, 3);
  const saved = readDiagnosis(store);
  assert.equal(saved.phase, "some");
  assert.equal(saved.focus, "Agent 工具调用");
  const plan = updatePlan(store, {});
  assert.ok(plan.updatedAt);
});

test("diagnose：phase 非法报 E_VALIDATE", async () => {
  const { store } = await tempStore();
  assert.throws(() => buildDiagnosis(store, { phase: "expert" }), /phase 必须是/);
});
