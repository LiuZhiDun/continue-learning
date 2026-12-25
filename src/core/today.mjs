// 学习闭环 P1：今日安排与 streak 推导（工作区级，只读计算，不写盘）。
// 口径：streak 按「当天完成至少一次复习」计；graceDays 内断签不清零，只打宽限标记。

import { dayKey, isValidDate, startOfDay, toDate } from "./time.mjs";
import {
  cardInProject,
  distinctReviewedCards,
  introducedToday,
  learnableNewCards,
  remainingDailyCap,
  reviewInProject,
  reviewsOnDay,
} from "./queue.mjs";
import { daysLeftFor } from "./goal-days.mjs";
import { goalWeekProgress } from "./goal-progress.mjs";
import { projectForWrite } from "../contracts.mjs";

/**
 * 连续复习天数。今天还没复习但宽限未用完时，从昨天继续数。
 * @param {Array<{reviewedAt: string}>} reviews
 * @param {{now?: Date, dayStartHour?: number, graceDays?: number}} opts
 */
export function computeStreak(reviews, opts = {}) {
  const now = opts.now ?? new Date();
  const dayStartHour = opts.dayStartHour ?? 4;
  const graceDays = Math.max(0, Math.min(7, Number(opts.graceDays ?? 0)));
  const days = new Set(reviews.map((log) => dayKey(toDate(log.reviewedAt), dayStartHour)));
  let streak = 0;
  let usedGrace = 0;
  let cursor = dayKey(now, dayStartHour);
  for (let step = 0; step < 400; step += 1) {
    if (days.has(cursor)) {
      streak += 1;
      cursor = shiftDay(cursor, -1);
      continue;
    }
    if (step === 0 && streak === 0) {
      // 今天还没复习：不算断签，从昨天开始数。
      cursor = shiftDay(cursor, -1);
      continue;
    }
    if (usedGrace < graceDays) {
      usedGrace += 1;
      cursor = shiftDay(cursor, -1);
      continue;
    }
    break;
  }
  return { current: streak, graceUsed: usedGrace, graceDays };
}

/** 未来 n 天每天要复习的卡片数（含逾期归到第 0 天）。 */
export function forecastDue(store, { now = new Date(), project = null, days = 7, dayStartHour = 4, cards = null } = {}) {
  const todayKey = dayKey(now, dayStartHour);
  const start = startOfDay(todayKey, dayStartHour).getTime();
  const end = now.getTime();
  const buckets = Array.from({ length: days }, (_, index) =>
    index === 0
      ? { day: shiftDay(todayKey, index), count: 0, overdue: 0, dueNow: 0, dueToday: 0, laterToday: 0 }
      : { day: shiftDay(todayKey, index), count: 0 },
  );
  const byKey = new Map(buckets.map((bucket) => [bucket.day, bucket]));
  for (const card of cards ?? store.listCards()) {
    if (!cardInProject(card, project)) continue;
    if (card.state === "new") continue;
    const due = toDate(card.due);
    // 按 dayStartHour 切分的逻辑日归桶；过去逾期（早于今天逻辑日起点）一律进首日。
    const key = due.getTime() < start ? todayKey : dayKey(due, dayStartHour);
    const bucket = byKey.get(key);
    if (!bucket) continue;
    bucket.count += 1;
    // 首柱同时给出分项：逾期待复习 / 今天此刻已该复习 / 今天稍后该复习；后续桶保持 {day, count}。
    if (bucket === buckets[0]) {
      const dueMs = due.getTime();
      if (dueMs < start) bucket.overdue += 1;
      else if (dueMs <= end) bucket.dueToday += 1;
      else bucket.laterToday += 1;
    }
  }
  if (buckets[0]) buckets[0].dueNow = buckets[0].overdue + buckets[0].dueToday;
  return buckets;
}

/**
 * 今日安排：该复习 + 新卡 + 预算 + 一句理由 + 7 天预报 + streak + 目标倒计时。
 * @param {ReturnType<import("./store.mjs").Store>} store
 * @param {{now?: Date, project?: string|null, dayStartHour?: number, dailyCap?: number, newPerDay?: number}} opts
 */
export function buildToday(store, opts = {}) {
  const now = opts.now ?? new Date();
  const project = opts.project ?? null;
  const cfg = store.config;
  const dayStartHour = opts.dayStartHour ?? cfg.dayStartHour ?? 4;
  const dailyCap = opts.dailyCap ?? cfg.dailyCap ?? 20;
  const newPerDay = opts.newPerDay ?? cfg.newPerDay ?? 5;

  const cards = (opts.cards ?? store.listCards()).filter((card) => cardInProject(card, project));
  const dueCards = cards.filter((card) => card.state !== "new" && toDate(card.due) <= now);
  const startToday = startOfDay(dayKey(now, dayStartHour), dayStartHour);
  const overdue = dueCards.filter((card) => toDate(card.due) < startToday).length;
  const newQuota = Math.max(0, newPerDay - introducedToday(store, now, dayStartHour, project));
  const newAvailable = cards.filter((card) => card.state === "new").length;
  const todayReviews = reviewsOnDay(store, now, dayStartHour).filter((log) => reviewInProject(log, project));
  const reviewedToday = todayReviews.length;
  const reviewedCardsToday = distinctReviewedCards(todayReviews);
  const remainingCap = remainingDailyCap(store, { now, dayStartHour, dailyCap, project });
  const newLearnable = learnableNewCards(newQuota, newAvailable, remainingCap);
  const todayKey = dayKey(now, dayStartHour);
  const createdToday = cards.filter((card) => {
    if (!card.createdAt) return false;
    const created = toDate(card.createdAt);
    return !Number.isNaN(created.getTime()) && dayKey(created, dayStartHour) === todayKey;
  }).length;
  // 新知识页按页面 id 去重、按首次创建时刻归入逻辑日；草稿/发布/驳回/删除不重复计数也不回扣。
  const pagesCreatedToday = [...(store.pageCreatedAt?.values() ?? [])].filter((at) => {
    // 正常路径只登记有效时间；这里仍防御旧/损坏状态，坏值跳过而不是让今日视图整体报错。
    return isValidDate(at) && dayKey(at, dayStartHour) === todayKey;
  }).length;
  const goal = cfg.goals ?? null;
  const weeklyMinutes = Number(goal?.weeklyMinutes ?? 0);
  const budgetMinutes = weeklyMinutes > 0 ? Math.max(5, Math.round(weeklyMinutes / 7)) : 15;
  const planned = Math.min(dueCards.length + newLearnable, remainingCap);
  const minutes = planned === 0 ? 0 : Math.max(3, Math.min(budgetMinutes, planned * 2));

  const parts = [];
  if (dueCards.length > 0) parts.push(`该复习 ${dueCards.length} 张`);
  if (newQuota > 0) {
    if (newLearnable > 0) parts.push(`新卡还能学 ${newLearnable} 张`);
    else if (remainingCap > 0) parts.push("新卡已学完");
  }
  if (remainingCap === 0) parts.push("今日已到上限");
  const reason = parts.length ? parts.join(" · ") : "今天没有该复习的卡，按自己的节奏来";

  const daysLeft = daysLeftFor(goal?.target, now);
  const weekProgress = goal ? goalWeekProgress(store, goal, { now, dayStartHour }) : null;

  return {
    due: { total: dueCards.length, overdue },
    newQuota,
    newAvailable,
    newLearnable,
    dailyCap,
    reviewedToday,
    reviewedCardsToday,
    createdToday,
    pagesCreatedToday,
    planned,
    budgetMinutes,
    minutes,
    reason,
    streak: computeStreak(store.reviews.filter((log) => reviewInProject(log, project)), { now, dayStartHour, graceDays: goal?.graceDays ?? 0 }),
    forecast: forecastDue(store, { now, project, dayStartHour, cards }),
    goal: goal
      ? {
          title: goal.title,
          target: goal.target ?? null,
          outcome: goal.outcome ?? null,
          weeklyMinutes,
          graceDays: goal.graceDays ?? 0,
          daysLeft,
          doneThisWeek: weekProgress.doneThisWeek,
          doneWeekReviews: weekProgress.doneWeekReviews,
          week: weekProgress.week,
        }
      : null,
    project: projectForWrite(project),
  };
}

/** "YYYY-MM-DD" 前后移动 n 天。 */
export function shiftDay(key, offset) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d + offset, 12);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
