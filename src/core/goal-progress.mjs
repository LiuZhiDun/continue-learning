// 目标的本周复习进度（只读派生）：goalStatus、buildToday 与 weeklySummary 共用同一口径。
// 周窗口按配置 dayStartHour 的逻辑日计算：含今天的 7 个逻辑日，最早逻辑日 00:00 起，至 now 止（两端含、不含未来）。

import { dayKey, localIso, startOfDay, toDate } from "./time.mjs";
import { projectMatches } from "../contracts.mjs";

export const GOAL_WEEK_MS = 7 * 86400000;
export const WEEK_DAYS = 7;

/** 逻辑日键前后移动 n 天（按本地日历，不按固定毫秒数，跨夏令时不丢天）。 */
function shiftDayKey(key, offset) {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year, month - 1, day + offset, 12);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * 周窗口：含今天的 7 个逻辑日。since 是第一个逻辑日的起点，窗口右端为 now（排除未来记录）。
 * @param {Date} now
 * @param {number} dayStartHour
 */
export function weekWindow(now = new Date(), dayStartHour = 4) {
  const endMs = now.getTime();
  const todayKey = dayKey(now, dayStartHour);
  const sinceKey = shiftDayKey(todayKey, -(WEEK_DAYS - 1));
  const sinceMs = startOfDay(sinceKey, dayStartHour).getTime();
  return { sinceMs, endMs, dayStartHour, since: localIso(new Date(sinceMs)) };
}

/**
 * 周活动聚合（只读）：weeklySummary 与 goalWeekProgress 的唯一来源。
 * project 省略/null/空串 = 当前工作区全部来源；字符串仅作旧标签只读筛选。
 * @param {import("./store.mjs").Store} store
 * @param {{now?: Date, project?: string|null, dayStartHour?: number}} [opts]
 */
export function weekActivity(store, opts = {}) {
  const now = opts.now ?? new Date();
  const project = opts.project ?? null;
  const dayStartHour = opts.dayStartHour ?? store.config.dayStartHour ?? 4;
  const { sinceMs, endMs, since } = weekWindow(now, dayStartHour);
  const allCards = new Set();
  const learnCardSet = new Set();
  const reviewCardSet = new Set();
  const byDay = new Map();
  const weakTags = new Map();
  const weekReviews = [];
  let reviewLogCount = 0;
  let learnLogCount = 0;
  let weakReviews = 0;
  for (const log of store.reviews ?? []) {
    if (!projectMatches(log.project, project)) continue;
    const atMs = toDate(log.reviewedAt).getTime();
    if (!(atMs >= sinceMs) || atMs > endMs) continue;
    weekReviews.push(log);
    allCards.add(log.cardId);
    const key = dayKey(new Date(atMs), dayStartHour);
    let day = byDay.get(key);
    if (!day) {
      day = { cards: new Set(), learnCards: new Set(), reviewCards: new Set(), again: 0 };
      byDay.set(key, day);
    }
    day.cards.add(log.cardId);
    if (log.reviewKind === "learn") {
      learnLogCount += 1;
      learnCardSet.add(log.cardId);
      day.learnCards.add(log.cardId);
    } else {
      reviewLogCount += 1;
      reviewCardSet.add(log.cardId);
      day.reviewCards.add(log.cardId);
    }
    if (log.rating === 0 || log.rating === 1) day.again += 1;
    if (log.rating <= 2) {
      weakReviews += 1;
      const card = store.getCard(log.cardId);
      for (const tag of card?.tags ?? []) {
        if (tag.startsWith("project/")) continue;
        weakTags.set(tag, (weakTags.get(tag) ?? 0) + 1);
      }
    }
  }
  const todayKey = dayKey(now, dayStartHour);
  const days = [];
  for (let i = 0; i < WEEK_DAYS; i += 1) {
    const key = shiftDayKey(todayKey, i - (WEEK_DAYS - 1));
    const entry = byDay.get(key);
    days.push({
      date: key,
      reviewed: entry ? entry.cards.size : 0,
      learned: entry ? entry.learnCards.size : 0,
      reviewedOnly: entry ? entry.reviewCards.size : 0,
      again: entry ? entry.again : 0,
    });
  }
  return {
    since,
    sinceMs,
    endMs,
    dayStartHour,
    project,
    days,
    weekReviews,
    totals: {
      reviews: reviewLogCount,
      cards: reviewCardSet.size,
      learnedReviews: learnLogCount,
      learnedCards: learnCardSet.size,
      allCards: allCards.size,
      weakReviews,
    },
    weakTags: [...weakTags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tag, count]) => ({ tag, count })),
  };
}

/**
 * @param {import("./store.mjs").Store} store
 * @param {{scope?: string|null}|null} goal 旧 scope 仅原样保留，不再切分单工作区目标
 * @param {{now?: Date, dayStartHour?: number}} [opts]
 */
export function goalWeekProgress(store, goal, opts = {}) {
  if (!goal) return { cards: [], weekReviews: [], doneThisWeek: 0, doneWeekReviews: 0 };
  const now = opts.now ?? new Date();
  // 单工作区单项目：目标属于整个工作区，旧 goal.scope 不再屏蔽其他来源的记录。
  const cards = store.listCards();
  const dayStartHour = opts.dayStartHour ?? store.config.dayStartHour ?? 4;
  const activity = weekActivity(store, { now, dayStartHour });
  return {
    cards,
    weekReviews: activity.weekReviews,
    doneThisWeek: activity.totals.allCards,
    doneWeekReviews: activity.weekReviews.length,
    week: {
      since: activity.since,
      dayStartHour: activity.dayStartHour,
      days: activity.days,
      totals: { ...activity.totals },
    },
  };
}
