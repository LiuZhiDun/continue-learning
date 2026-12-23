// 诊断（开课向导）：用「现在到哪一步」决定起点，而不是默认从零讲起。
// 结果写进工作区 plan.json 的 diagnosis，路径建议由 suggestPath() 给出（是否采纳交给 cl_plan）。

import { ClError, ERROR_CODES } from "../contracts.mjs";
import { diagnosisForGoal, readPlan, updatePlan } from "./plan.mjs";
import { localIso } from "./time.mjs";

export const PHASES = Object.freeze(["beginner", "some", "solid"]);

const PHASE_LABELS = Object.freeze({
  beginner: "从零开始",
  some: "有点基础",
  solid: "想先验证",
});

/** @param {{phase: string, focus?: string, target?: string}} input */
export function validateDiagnosis(input = {}) {
  const phase = String(input.phase ?? "");
  if (!PHASES.includes(phase)) {
    throw new ClError(ERROR_CODES.VALIDATE, `phase 必须是 ${PHASES.join(" / ")}（现在到哪一步）`);
  }
  const cleaned = { phase, at: localIso(new Date()) };
  if (input.focus != null) cleaned.focus = String(input.focus).trim().slice(0, 80);
  if (input.target != null) cleaned.target = String(input.target).trim().slice(0, 120);
  return cleaned;
}

/**
 * 记录诊断结论；返回建议路径（未写入 plan，需用户/agent 用 cl_plan 采纳）。
 * @param {ReturnType<import("./store.mjs").Store>} store
 * @param {{phase: string, focus?: string, target?: string}} input
 */
export function buildDiagnosis(store, input) {
  const diagnosis = validateDiagnosis(input);
  const goal = store.config.goals ?? null;
  if (goal) {
    diagnosis.goalTitle = String(goal.title ?? "");
    diagnosis.goalOutcome = String(goal.outcome ?? "");
  }
  updatePlan(store, { diagnosis });
  const topic = diagnosis.focus ?? "";
  return {
    ...diagnosis,
    phaseLabel: PHASE_LABELS[diagnosis.phase],
    suggestion: suggestPath(diagnosis.phase, topic),
    hint: "确认后用 cl_plan 写入路径；不想建计划也可以直接 cl_start_session 开始。",
  };
}

/** 路径建议：按起点给不同粒度，solid 直接进检验。 */
export function suggestPath(phase, topic = "") {
  const subject = topic ? `「${topic}」` : "";
  if (phase === "beginner") {
    return [
      { title: `${subject}是什么：核心概念`, kind: "concept" },
      { title: "它怎么运转：一次完整流程", kind: "concept" },
      { title: "最容易踩的坑", kind: "practice" },
      { title: "动手做一个小例子", kind: "project" },
    ];
  }
  if (phase === "some") {
    return [
      { title: `${subject}的关键机制（跳过入门）`, kind: "concept" },
      { title: "真实场景里的取舍", kind: "practice" },
      { title: "做一次端到端练习", kind: "project" },
    ];
  }
  return [
    { title: `${subject}的边界与失败模式`, kind: "practice" },
    { title: "用一个真实问题检验", kind: "project" },
  ];
}

export function readDiagnosis(store) {
  return diagnosisForGoal(readPlan(store).diagnosis ?? null, store.config.goals ?? null);
}
