import test from "node:test";
import assert from "node:assert/strict";
import { loopProgress, loopSentence } from "../src/core/sop.mjs";
import { setConfigValue, patchConfig } from "../src/core/config.mjs";
import { buildDiagnosis } from "../src/core/diagnose.mjs";
import { updatePlan } from "../src/core/plan.mjs";
import { addCards } from "../src/core/cards.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { draftPage } from "../src/core/pages.mjs";
import { tempStore } from "./helpers.mjs";

const NOW = new Date("2026-12-25T10:00:00+08:00");
const PROJECT = "demo-project";

async function seedReviewedAndFinished(store) {
  setConfigValue(store, { key: "goals", value: { title: "验收只读闭环", outcome: "完成真实学习步骤", weeklyMinutes: 120, scope: PROJECT } });
  buildDiagnosis(store, { phase: "beginner", focus: "只读检查不阻塞自检" });
  updatePlan(store, { nodes: [{ title: "只读检查不是完成门槛", kind: "concept" }] });
  addCards(store, {
    project: PROJECT,
    cards: [{ front: "只读检查应该记为完成吗？", back: "不应该", source: { kind: "self" } }],
  });
  const sessions = new Sessions({ store, now: () => NOW });
  const started = sessions.create({ mode: "standard", project: PROJECT });
  const first = sessions.next({ sessionId: started.sessionId });
  sessions.review({ sessionId: started.sessionId, cardId: first.card.cardId, rating: 4 });
  sessions.finish({ sessionId: started.sessionId });
}

test("BUG-167：只读阶段回顾与维护不冒充完成，前七项有真实事实时闭环即可完成", async () => {
  const { store } = await tempStore();
  await seedReviewedAndFinished(store);
  draftPage(store, { title: "真实沉淀页", slug: "bug-167-sediment", body: "页面是真实学习产物。", project: PROJECT });

  // 真实流程留下的七个学习事实已齐；旧代码仍把只读阶段回顾当成下一步。
  const complete = loopProgress(store, { project: PROJECT, now: NOW });
  assert.equal(complete.complete, true, "七个可持久核对的学习事实齐全后应完成");
  assert.equal(complete.next, null, "只读检查不应永久成为下一步");
  for (const id of ["goal", "diagnose", "plan", "learn", "review", "finish", "sediment"]) {
    assert.equal(complete.stages.find((item) => item.id === id)?.done, true, `${id} 应有真实事实依据`);
  }
  for (const id of ["stage", "maintain"]) {
    const stage = complete.stages.find((item) => item.id === id);
    assert.equal(stage.readOnly, true);
    assert.equal(stage.done, null);
  }
  const sentence = loopSentence(complete);
  assert.doesNotMatch(sentence, /九步都走过|下一步：阶段回顾|下一步：维护知识库/);
  assert.match(sentence, /随时/);

  // 旧版本或手工脚本可能留下这两个旧字段；它们不再能代表当前完成，也不能把只读项说成已完成。
  patchConfig(store, { loop: { ...(store.config.loop ?? {}), lastStageAt: NOW.toISOString(), lastMaintainAt: NOW.toISOString() } });
  const legacy = loopProgress(store, { project: PROJECT, now: NOW });
  assert.equal(legacy.complete, true);
  assert.equal(legacy.next, null);
  for (const id of ["stage", "maintain"]) {
    const stage = legacy.stages.find((item) => item.id === id);
    assert.equal(stage.readOnly, true, `${id} 应显式标为只读检查`);
    assert.equal(stage.done, null, `${id} 的旧字段不能让它看起来已完成`);
  }
});

test("BUG-167：只读检查缺失不阻塞下一步，缺失的持久事实才阻塞", async () => {
  const { store } = await tempStore();
  const initial = loopProgress(store, { project: PROJECT, now: NOW });
  assert.equal(initial.next.id, "goal");
  assert.equal(initial.complete, false);
  for (const stage of initial.stages) {
    if (stage.id === "stage" || stage.id === "maintain") {
      assert.equal(stage.readOnly, true);
      assert.equal(stage.done, null);
    }
  }
  assert.notEqual(initial.next.readOnly, true, "下一步不应落到只读检查上");
});
