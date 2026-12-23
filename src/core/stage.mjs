// 阶段回顾：把"这阵子学得怎么样"收成一句话 + 两个最常卡住的点 + 下一步建议。
// 只读派生：不写状态，不产生新分数口径。

import { ClError, ERROR_CODES, normalizeProject } from "../contracts.mjs";
import { computeStreak } from "./today.mjs";
import { daysLeftFor } from "./goal-days.mjs";
import { planView } from "./plan.mjs";
import { startOfDay, dayKey, toDate } from "./time.mjs";
import { reviewInProject } from "./queue.mjs";

const WINDOW_DAYS = 14;

export function buildStageReview(store, { now = new Date(), project = null, dayStartHour = 4, plan: preloadedPlan = null } = {}) {
  const goalRaw = store.config.goals ?? null;
  const scope = normalizeProject(project);
  const goal = goalRaw && (goalRaw.scope ?? null) === scope ? goalRaw : null;
  const plan = preloadedPlan ?? planView(store);
  const reviews = (store.reviews ?? []).filter((review) => reviewInProject(review, normalizeProject(project)));
  const cutoff = startOfDay(dayKey(now, dayStartHour), dayStartHour);
  cutoff.setUTCDate(cutoff.getUTCDate() - WINDOW_DAYS);
  const windowReviews = reviews.filter((review) => {
    const at = toDate(review.reviewedAt).getTime();
    return Number.isFinite(at) && at >= cutoff.getTime();
  });

  const byCard = new Map();
  for (const review of reviews) {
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
      ? `先把「${plan.activeNode.title}」这一项收掉`
      : "先把当前学习项收掉，再开下一关";
  } else if (streak.current >= 3) {
    next = `保持每天 ${goal?.weeklyMinutes ? Math.max(5, Math.round(goal.weeklyMinutes / 7)) : 10} 分钟，下周过一遍最常卡住的点`;
  } else if (weakest.length > 0) {
    next = `下次先挑「${weakest[0].front.slice(0, 24)}」这类卡再想一遍`;
  } else {
    next = "下次先过一遍该复习的卡，再决定要不要建新页面";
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
