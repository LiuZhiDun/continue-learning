// 阶段回顾：把"这阵子学得怎么样"收成一句话 + 两个最常卡住的点 + 下一步建议。
// 只读派生：不写状态，不产生新分数口径。

import { ClError, ERROR_CODES } from "../contracts.mjs";
import { computeStreak, shiftDay } from "./today.mjs";
import { daysLeftFor } from "./goal-days.mjs";
import { planView } from "./plan.mjs";
import { startOfDay, dayKey, toDate } from "./time.mjs";
import { reviewInProject } from "./queue.mjs";

const WINDOW_DAYS = 14;

export function buildStageReview(store, { now = new Date(), project = null, dayStartHour: requestedDayStart = null, plan: preloadedPlan = null } = {}) {
  const dayStartHour = requestedDayStart ?? store.config.dayStartHour ?? 4;
  const goalRaw = store.config.goals ?? null;
  // 旧 goal.scope 仅保留为来源信息，不再把单工作区目标屏蔽成 null。
  const goal = goalRaw;
  const plan = preloadedPlan ?? planView(store);
  const reviews = (store.reviews ?? []).filter((review) => reviewInProject(review, project));
  // 近 14 天 = 含今天的 14 个逻辑日桶（今天 + 前 13 天），并截止到 now。
  const todayKey = dayKey(now, dayStartHour);
  const cutoffMs = startOfDay(shiftDay(todayKey, -(WINDOW_DAYS - 1)), dayStartHour).getTime();
  const nowMs = now.getTime();
  const windowReviews = reviews.filter((review) => {
    const at = toDate(review.reviewedAt).getTime();
    return Number.isFinite(at) && at >= cutoffMs && at <= nowMs;
  });

  const byCard = new Map();
  for (const review of windowReviews) {
    const entry = byCard.get(review.cardId) ?? { id: review.cardId, tries: 0, passes: 0 };
    entry.tries += 1;
    if (review.rating >= 3) entry.passes += 1;
    byCard.set(review.cardId, entry);
  }
  const cards = new Map(store.listCards().map((card) => [card.id, card]));
  const weakest = [...byCard.values()]
    .filter((entry) => entry.tries >= 2 && cards.has(entry.id))
    .map((entry) => ({
      id: entry.id,
      front: String(cards.get(entry.id).front ?? "").slice(0, 60),
      tries: entry.tries,
      passes: entry.passes,
      passRate: Math.round((entry.passes / entry.tries) * 100),
    }))
    .sort((a, b) => a.passRate - b.passRate)
    .slice(0, 2);

  const streak = computeStreak(reviews, { now, dayStartHour, graceDays: goal?.graceDays ?? 0 });
  const units = plan.progress;
  const passedInWindow = windowReviews.filter((review) => review.rating >= 3).length;

  let next;
  if (units.total > 0 && units.done < units.total) {
    next = plan.activeNode
      ? `下次可以从「${plan.activeNode.title}」继续`
      : "下次可以从现在这一小步接着往下走";
  } else if (streak.current >= 3) {
    next = `按自己舒服的节奏，每天留 ${goal?.weeklyMinutes ? Math.max(5, Math.round(goal.weeklyMinutes / 7)) : 10} 分钟就好；想的话，回头翻翻最近常想再听一遍的内容`;
  } else if (weakest.length > 0) {
    next = `下次可以再看看「${weakest[0].front.slice(0, 24)}」，想起多少算多少`;
  } else {
    next = "下次先看看想回看的卡，再决定要不要记下新的一页";
  }

  return {
    windowDays: WINDOW_DAYS,
    reviewed: new Set(windowReviews.map((review) => review.cardId)).size,
    reviewedEvents: windowReviews.length,
    passed: passedInWindow,
    streak,
    units,
    weakest,
    next,
    goal: goal ? { title: goal.title, daysLeft: daysLeftFor(goal.target, now) } : null,
  };
}

/** 一句话版本，给 cl_finish_session/收尾用。 */
export function stageSentence(review) {
  if (!review) throw new ClError(ERROR_CODES.STATE, "还没有可回顾的学习记录");
  const parts = [];
  if (review.streak.current > 0) parts.push(`连续 ${review.streak.current} 天`);
  if (review.units.total > 0) parts.push(`已完成 ${review.units.done}/${review.units.total} 个学习项`);
  if (review.reviewed > 0) parts.push(`近 ${review.windowDays} 天回忆过 ${review.reviewed} 张（${review.reviewedEvents ?? review.reviewed} 次）`);
  return `${parts.join(" · ") || "还没开始"}；下一步：${review.next}`;
}
