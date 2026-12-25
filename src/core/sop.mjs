// 学习闭环 SOP 自检：七项有持久学习事实的步骤判完成，两项只读检查随时可做。
// 只看工作区里已经落下的数据，不猜测、不写状态，也不把只读调用当完成证据。

import { listPages } from "./pages.mjs";
import { listIdeas } from "./ideas.mjs";
import { planView } from "./plan.mjs";
import { readDiagnosis } from "./diagnose.mjs";
import { computeStreak } from "./today.mjs";

export const LOOP_STAGES = Object.freeze([
  { id: "goal", label: "设定目标", hint: "说清学什么、想达到什么效果" },
  { id: "diagnose", label: "诊断起点", hint: "告诉我从零、有基础，还是先测一下" },
  { id: "plan", label: "排一条路径", hint: "把学习拆成单元或关卡" },
  { id: "learn", label: "开始学习", hint: "至少过一张卡" },
  { id: "review", label: "记录回忆感受", hint: "按自己此刻的真实感受选 1–4（想再听一遍到很顺畅），5 可选" },
  { id: "finish", label: "收尾总结", hint: "说清今天串起了什么，留一个 seed" },
  { id: "sediment", label: "沉淀迭代", hint: "把一段理解落成页或想法" },
  { id: "stage", label: "阶段回顾", hint: "回看近两周的节奏与常想再听一遍的内容", readOnly: true },
  { id: "maintain", label: "维护知识库", hint: "整理页面、合并重复", readOnly: true },
]);

/** @param {object} store @param {object} opts */
export function loopProgress(store, { project = null, now = new Date(), dayStartHour = 4, plan: preloadedPlan = null } = {}) {
  const config = store.config ?? {};
  const goal = config.goals ?? null;
  const plan = preloadedPlan ?? planView(store);
  const diagnosis = plan.diagnosis ?? readDiagnosis(store);
  const reviews = store.reviews ?? [];
  const cards = store.listCards();
  const pageCount = listPages(store, { project }).items.length + listPages(store, { project, status: "draft" }).items.length;
  const ideas = listIdeas(store, { project, limit: 5 });
  const loop = config.loop ?? null;
  const completed = loop?.lastFinishAt != null;

  const done = {
    goal: Boolean(goal?.title),
    diagnose: Boolean(diagnosis?.phase),
    plan: plan.nodes.length > 0,
    learn: cards.length > 0,
    review: reviews.length > 0,
    finish: completed,
    sediment: pageCount > 0 || ideas.length > 0,
  };

  const stages = LOOP_STAGES.map((stage) => ({
    ...stage,
    done: stage.readOnly ? null : done[stage.id],
  }));
  const next = stages.find((stage) => !stage.readOnly && !stage.done) ?? null;
  const streak = computeStreak(reviews, { now, dayStartHour, graceDays: goal?.graceDays ?? 0 });

  return {
    stages,
    next,
    complete: next === null,
    streak: streak.current,
    counts: { cards: cards.length, reviews: reviews.length, pages: pageCount, ideas: ideas.length },
  };
}

/** 一句话：下一步该做什么。 */
export function loopSentence(progress) {
  if (!progress) return "";
  if (progress.complete) return "有持久学习记录的七项都已完成；阶段回顾和维护知识库可以随时进行，不计完成。接下来按自己的节奏继续就好。";
  return `下一步：${progress.next.label}——${progress.next.hint}`;
}
