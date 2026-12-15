// 学习闭环 SOP 自检：按 SOP 九阶段检查哪些走完了、下一步该在哪。
// 只看工作区里已经落下的数据，不猜测、不写状态。

import { normalizeProject } from "../contracts.mjs";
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
  { id: "review", label: "复习判分", hint: "给过过的卡标注 0–5" },
  { id: "finish", label: "收尾总结", hint: "说清今天串起了什么，留一个 seed" },
  { id: "sediment", label: "沉淀迭代", hint: "把一段理解落成页或想法" },
  { id: "stage", label: "阶段回顾", hint: "回看近两周的节奏与最卡的点" },
  { id: "maintain", label: "维护知识库", hint: "整理页面、合并重复" },
]);

/** @param {object} store @param {object} opts */
export function loopProgress(store, { project = null, now = new Date(), dayStartHour = 4, plan: preloadedPlan = null } = {}) {
  const p = normalizeProject(project);
  const config = store.config ?? {};
  const goalRaw = config.goals ?? null;
  const goal = goalRaw && (goalRaw.scope ?? null) === p ? goalRaw : null;
  const plan = preloadedPlan ?? planView(store);
  const diagnosis = plan.diagnosis ?? readDiagnosis(store);
  const reviews = (store.reviews ?? []).filter((review) => review.project === p);
  const cards = store.listCards().filter((card) => (card.project ?? null) === p);
  const pageCount = listPages(store, { project: p }).items.length + listPages(store, { project: p, status: "draft" }).items.length;
  const ideas = listIdeas(store, { project: p, limit: 5 });
  const loop = config.loop ?? null;
  const completed = (loop?.finishedProjects ?? []).includes(p) || loop?.lastFinishAt != null;
  const maintained = loop?.lastMaintainAt != null;

  const done = {
    goal: Boolean(goal?.title),
    diagnose: Boolean(diagnosis?.phase),
    plan: plan.nodes.length > 0,
    learn: cards.length > 0,
    review: reviews.length > 0,
    finish: completed,
    sediment: pageCount > 0 || ideas.length > 0,
    stage: Boolean(loop?.lastStageAt),
    maintain: maintained,
  };

  const stages = LOOP_STAGES.map((stage) => ({
    ...stage,
    done: done[stage.id],
  }));
  const next = stages.find((stage) => !stage.done) ?? null;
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
  if (progress.complete) return "闭环九步都走过了，接下来按自己的节奏继续就行。";
  return `下一步：${progress.next.label}——${progress.next.hint}`;
}
