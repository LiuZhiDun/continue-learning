// 队列：该复习/新卡/配额/模式/交错；以及 heartbeat 口径的队列摘要。
// 全部由 cards + reviews 计算，不落新表（DESIGN §9.1）。

import { dayKey, startOfToday, toDate, localIso } from "./time.mjs";
import { computeStreak } from "./today.mjs";
import { MODE_LIMITS, projectMatches } from "../contracts.mjs";
import { describeTodayReason } from "./plan-reason.mjs";

const DAY_MS = 86400000;

/** 该卡是否落在给定只读筛选范围；省略/null/空串/default = 当前工作区全部来源。 */
export function cardInProject(card, project) {
  return projectMatches(card.project, project);
}

/** 复习日志与卡片共用同一工作区读过滤。 */
export function reviewInProject(log, project) {
  return projectMatches(log?.project, project);
}

/** 当日（按 dayStartHour）的复习记录。 */
export function reviewsOnDay(store, now, dayStartHour) {
  const key = dayKey(now, dayStartHour);
  return store.reviews.filter((log) => dayKey(toDate(log.reviewedAt), dayStartHour) === key);
}

/**
 * 今日剩余可用的每日总上限：dailyCap 减去今日已记录的复习事件数。
 * allProjects=true 强制全部；否则按 projectMatches（省略/null 也已是全部来源）。
 */
export function remainingDailyCap(store, { now, dayStartHour = 4, dailyCap = 20, project = null, allProjects = false } = {}) {
  const today = reviewsOnDay(store, now, dayStartHour);
  // 每日总上限属于整个工作区；project 只筛展示来源，不能成为绕过额度的开关。
  const used = today.length;
  return Math.max(0, dailyCap - used);
}

/** 真实可学的新卡数：新卡额度、库内新卡库存与今日剩余总上限三者取小。 */
export function learnableNewCards(newQuota, newAvailable, remainingCap) {
  return Math.max(0, Math.min(newQuota, newAvailable, remainingCap));
}

/** 回忆日志的去重卡数：缺失、空串或非字符串 cardId 仍算事件，但不算一张卡。 */
export function distinctReviewedCards(logs) {
  return new Set(
    logs
      .map((log) => log?.cardId)
      .filter((id) => typeof id === "string" && id.trim().length > 0),
  ).size;
}

/** 今日已引入的新卡数（首次复习在今天）。 */
export function introducedToday(store, now, dayStartHour, project = undefined) {
  const todayKey = dayKey(now, dayStartHour);
  const firstAt = new Map();
  for (const log of store.reviews) {
    const at = toDate(log.reviewedAt).getTime();
    if (!Number.isFinite(at)) continue;
    const prev = firstAt.get(log.cardId);
    if (prev === undefined || at < prev) firstAt.set(log.cardId, at);
  }
  let count = 0;
  for (const at of firstAt.values()) {
    if (dayKey(new Date(at), dayStartHour) === todayKey) count += 1;
  }
  return count;
}

/** 交错排列：按首个 tag 轮转，避免同主题连续。 */
export function interleave(cards) {
  if (cards.length <= 2) return cards;
  const buckets = new Map();
  for (const card of cards) {
    const tag = (card.tags ?? []).find((item) => item.startsWith("project/")) ?? card.tags?.[0] ?? "";
    const list = buckets.get(tag) ?? [];
    list.push(card);
    buckets.set(tag, list);
  }
  if (buckets.size === 1) return cards;
  const lists = [...buckets.values()];
  const result = [];
  let index = 0;
  while (result.length < cards.length) {
    for (const list of lists) {
      if (index < list.length) result.push(list[index]);
    }
    index += 1;
  }
  return result;
}

/**
 * 构建取卡队列。
 * @param {object} store
 * @param {{now: Date, project: string|null, mode?: string, limit?: number, dayStartHour?: number, dailyCap?: number, newPerDay?: number, excludeIds?: Iterable<string>}} opts
 */
export function buildQueue(store, opts) {
  const now = opts.now;
  const cfg = store.config;
  const dayStartHour = opts.dayStartHour ?? cfg.dayStartHour ?? 4;
  const dailyCap = opts.dailyCap ?? cfg.dailyCap ?? 20;
  const newPerDay = opts.newPerDay ?? cfg.newPerDay ?? 5;
  const mode = opts.mode ?? "standard";
  const limit = opts.limit ?? MODE_LIMITS[mode] ?? 8;
  const exclude = new Set(opts.excludeIds ?? []);

  const tagFilter = Array.isArray(opts.tags) && opts.tags.length ? new Set(opts.tags) : null;
  const cards = store
    .listCards()
    .filter((card) => cardInProject(card, opts.project))
    .filter((card) => !tagFilter || (card.tags ?? []).some((tag) => tagFilter.has(tag)));
  const active = cards.filter((card) => !exclude.has(card.id));
  const dueAll = active
    .filter((card) => card.state !== "new" && toDate(card.due) <= now)
    .sort((a, b) => toDate(a.due) - toDate(b.due));
  const overdue = dueAll.filter((card) => toDate(card.due) < startOfToday(now, dayStartHour)).length;
  const newAll = active
    .filter((card) => card.state === "new")
    .sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt));

  const remainingCap = remainingDailyCap(store, { now, dayStartHour, dailyCap, project: opts.project });
  // 新卡额度按项目算：别的项目今天已引入的新卡不能吃掉本项目的额度（与 cl_today 同口径，BUG-77）。
  const newQuota = Math.max(0, newPerDay - introducedToday(store, now, dayStartHour, opts.project));
  const newAvailable = newAll.length;
  const newLearnable = learnableNewCards(newQuota, newAvailable, remainingCap);

  let due = dueAll;
  let fresh = newAll.slice(0, newQuota);
  if (mode === "light") {
    due = dueAll.slice(0, Math.min(limit, 3));
    fresh = [];
  } else if (mode === "deep") {
    // 深聊：只取 1 张，优先该复习的卡；不混新卡。
    due = dueAll.slice(0, 1);
    fresh = [];
    if (due.length === 0) fresh = newAll.slice(0, 1);
  } else if (mode === "new") {
    // 新卡模式：只出新卡，不混入到期旧卡（BUG-117）。
    due = [];
    fresh = newAll.slice(0, newQuota);
  }

  const picked = interleave([...due, ...fresh]).slice(0, Math.max(0, Math.min(limit, remainingCap)));
  return {
    items: picked,
    due: { total: dueAll.length, overdue },
    new: { quotaLeft: newQuota, available: newAvailable, learnable: newLearnable, remainingCap, newPerDay },
    capped: remainingCap === 0,
    mode,
    limit,
  };
}

/** 队列摘要（heartbeat）：due 含逾期，overdue 是其中已过今日起点的部分。 */
export function reviewStatus(store, opts = {}) {
  const now = opts.now ?? new Date();
  const project = opts.project ?? null;
  const cfg = store.config;
  const dayStartHour = opts.dayStartHour ?? cfg.dayStartHour ?? 4;
  const cards = store.listCards().filter((card) => cardInProject(card, project));
  const dueCards = cards.filter((card) => card.state !== "new" && toDate(card.due) <= now);
  const overdue = dueCards.filter((card) => toDate(card.due) < startOfToday(now, dayStartHour));
  const byProject = {};
  for (const card of dueCards) {
    const key = card.project ?? "null";
    byProject[key] = (byProject[key] ?? 0) + 1;
  }
  const nextDueAt = cards
    .filter((card) => card.state !== "new")
    .map((card) => toDate(card.due).getTime())
    .sort((a, b) => a - b)[0];

  const scopedReviews = store.reviews.filter((log) => reviewInProject(log, project));
  const todayKey = dayKey(now, dayStartHour);
  const today = scopedReviews.filter((log) => dayKey(toDate(log.reviewedAt), dayStartHour) === todayKey);
  // 与 cl_today 共用同一实现：今天没复习不清零，断签在 graceDays 内只丢宽限。
  const streak = computeStreak(scopedReviews, {
    now,
    dayStartHour,
    graceDays: store.config.goals?.graceDays ?? 0,
  });
  const lastReview = scopedReviews.length
    ? scopedReviews[scopedReviews.length - 1].reviewedAt
    : null;

  const newQuotaLeft = Math.max(0, (cfg.newPerDay ?? 5) - introducedToday(store, now, dayStartHour, project));
  const newAvailable = cards.filter((card) => card.state === "new").length;
  const remainingCap = remainingDailyCap(store, {
    now,
    dayStartHour,
    dailyCap: cfg.dailyCap ?? 20,
    project,
  });

  const newLearnable = learnableNewCards(newQuotaLeft, newAvailable, remainingCap);
  return {
    due: { total: dueCards.length, overdue: overdue.length, byProject },
    new: { quotaLeft: newQuotaLeft, available: newAvailable, learnable: newLearnable, remainingCap, newPerDay: cfg.newPerDay ?? 5 },
    reason: describeTodayReason({
      dueTotal: dueCards.length,
      newQuota: newQuotaLeft,
      newAvailable,
      newLearnable,
      remainingCap,
      newPerDay: cfg.newPerDay ?? 5,
    }),
    candidates: store.candidates.length,
    nextDueAt: nextDueAt ? localIso(new Date(nextDueAt)) : null,
    lastReviewedAt: lastReview,
    todayDone: today.length,
    reviewedCardsToday: distinctReviewedCards(today),
    streak: { days: streak.current, graceUsed: streak.graceUsed, graceDays: streak.graceDays },
  };
}

export { DAY_MS };
