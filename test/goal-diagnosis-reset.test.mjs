import test from "node:test";
import assert from "node:assert/strict";
import { setConfigValue, loadConfig } from "../src/core/config.mjs";
import { buildDiagnosis, readDiagnosis } from "../src/core/diagnose.mjs";
import { planView, readPlan, reorderPlan, updatePlan } from "../src/core/plan.mjs";
import { tempStore } from "./helpers.mjs";

const OLD_GOAL = { title: "旧目标", outcome: "旧成果", weeklyMinutes: 120, scope: "demo-project" };

test("切换目标：清掉旧目标下的 diagnosis，planSnapshot 不再并排展示旧诊断", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "goals", value: OLD_GOAL });
  buildDiagnosis(store, { phase: "some", focus: "旧主题", target: "旧成果" });
  assert.equal(planView(store).diagnosis.focus, "旧主题");

  setConfigValue(store, { key: "goals", value: { ...OLD_GOAL, title: "新目标", outcome: "新成果" } });
  assert.equal(loadConfig(store.dir).config.goals.title, "新目标");
  assert.equal(readPlan(store).diagnosis, null, "旧诊断不应继续持久化");
  assert.equal(planView(store).diagnosis, null, "旧诊断不应出现在目标已切换的 planSnapshot");
  assert.equal(readDiagnosis(store), null);
});

test("只调整同目标的期限/预算等不丢诊断；改成果或清除目标会丢", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "goals", value: OLD_GOAL });
  buildDiagnosis(store, { phase: "beginner", focus: "当前主题", target: "旧成果" });

  setConfigValue(store, { key: "goals", value: { ...OLD_GOAL, target: "2027-03-01", weeklyMinutes: 300, graceDays: 2 } });
  assert.equal(planView(store).diagnosis.focus, "当前主题", "同一目标只调期限/预算/宽限不应清诊断");

  setConfigValue(store, { key: "goals", value: { ...OLD_GOAL, outcome: "新成果" } });
  assert.equal(planView(store).diagnosis, null, "成果改变即视为新目标上下文");

  setConfigValue(store, { key: "goals", value: OLD_GOAL });
  buildDiagnosis(store, { phase: "solid", focus: "另一主题", target: "旧成果" });
  setConfigValue(store, { key: "goals", value: null });
  assert.equal(planView(store).diagnosis, null, "清除目标时也清掉只属于旧目标的诊断");
});

test("无效的新目标被拒绝时保留原目标和诊断", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "goals", value: OLD_GOAL });
  buildDiagnosis(store, { phase: "some", focus: "保持", target: "旧成果" });
  assert.throws(() => setConfigValue(store, { key: "goals", value: { title: "新目标", weeklyMinutes: 1 } }), /15–1400/);
  assert.equal(loadConfig(store.dir).config.goals.title, "旧目标");
  assert.equal(planView(store).diagnosis.focus, "保持");
});

test("升级前遗留的无目标绑定诊断不冒充当前目标；重新诊断绑定当前目标", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "goals", value: OLD_GOAL });
  updatePlan(store, { diagnosis: { phase: "some", focus: "遗留旧主题", target: "旧成果", at: "2026-12-19T10:00:00+08:00" } });
  assert.equal(readPlan(store).diagnosis.focus, "遗留旧主题", "读取原始记录不销毁历史");
  assert.equal(planView(store).diagnosis, null, "旧记录没有当前目标身份，不在新目标旁展示");
  assert.equal(readDiagnosis(store), null);

  buildDiagnosis(store, { phase: "some", focus: "新主题", target: "旧成果" });
  assert.equal(planView(store).diagnosis.focus, "新主题");
  assert.equal(planView(store).diagnosis.goalTitle, "旧目标");
  assert.equal(planView(store).diagnosis.goalOutcome, "旧成果");
  assert.equal(readDiagnosis(store).focus, "新主题", "新诊断与当前目标一致时照常可读");

  setConfigValue(store, { key: "goals", value: null });
  const withNoGoal = planView(store).diagnosis;
  assert.equal(withNoGoal, null, "清除目标时仍清空");
});

test("无目标时既有与新建诊断照常可见；初建目标不误删尚未绑定的有效诊断", async () => {
  const { store } = await tempStore();
  buildDiagnosis(store, { phase: "beginner", focus: "先诊断", target: "先想清楚" });
  assert.equal(planView(store).diagnosis.focus, "先诊断", "没有目标时不按身份隐藏");
  setConfigValue(store, { key: "goals", value: OLD_GOAL });
  assert.equal(planView(store).diagnosis, null, "初建目标后，无绑定的历史诊断不能冒认新目标");
  assert.ok(readPlan(store).diagnosis, "初建目标不物理清除诊断快照");
});

test("路径换序回执与只读视图一致：不重新泄漏未绑定当前目标的旧诊断", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "goals", value: OLD_GOAL });
  updatePlan(store, {
    nodes: [{ id: "n1", title: "一" }, { id: "n2", title: "二" }],
    diagnosis: { phase: "some", focus: "遗留旧主题", target: "旧成果", at: "2026-12-19T10:00:00+08:00" },
  });
  assert.equal(planView(store).diagnosis, null);

  const view = reorderPlan(store, ["n2", "n1"]);
  assert.equal(view.diagnosis, null, "换序写入回执不能带出未绑定当前目标的旧诊断");
  assert.deepEqual(view.nodes.map((node) => node.id), ["n2", "n1"], "换序及原有节点内容仍正常");
  assert.equal(readPlan(store).diagnosis.focus, "遗留旧主题", "只隐藏，不物理删除历史记录");
});
