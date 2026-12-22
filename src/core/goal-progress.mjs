// 目标的本周复习进度（只读派生）：goalStatus 与 buildToday 共用同一口径。
// 按目标 scope 统计滚动 7×24 小时内的复习事件：张数去重、次数按事件数。

import { toDate } from "./time.mjs";

export const GOAL_WEEK_MS = 7 * 86400000;

/**
 * @param {import("./store.mjs").Store} store
 * @param {{scope?: string|null}|null} goal
 * @param {{now?: Date}} [opts]
 */
export function goalWeekProgress(store, goal, opts = {}) {
  if (!goal) return { cards: [], weekReviews: [], doneThisWeek: 0, doneWeekReviews: 0 };
  const now = opts.now ?? new Date();
  const scope = goal.scope ?? null;
  const cards = store.listCards().filter((card) => (card.project ?? null) === scope);
  const since = now.getTime() - GOAL_WEEK_MS;
  const weekReviews = store.reviews.filter(
    (log) => (log.project ?? null) === scope && toDate(log.reviewedAt).getTime() >= since,
  );
  return {
    cards,
    weekReviews,
    doneThisWeek: new Set(weekReviews.map((log) => log.cardId)).size,
    doneWeekReviews: weekReviews.length,
  };
}
