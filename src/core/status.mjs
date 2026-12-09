// 教练状态（只读派生）：盲区、首轮通过率、错题类型、掌握度、按天趋势。
// 全部由 cards + reviews 聚合，不落新表（DESIGN §9.1）。

import { cardInProject } from "./queue.mjs";
import { dayKey, localIso, toDate } from "./time.mjs";

const MASTERY = { unstable: "不稳", growing: "在长", stable: "已稳" };

function reviewsOfCard(store, cardId) {
  return store.cardReviews(cardId);
}

function averageRecent(store, cardId, n = 5) {
  const list = reviewsOfCard(store, cardId).slice(-n).map((log) => log.rating);
  if (list.length === 0) return null;
  return list.reduce((sum, value) => sum + value, 0) / list.length;
}

function masteryOf(store, card) {
  const avg = averageRecent(store, card.id, 5);
  if (card.state === "new" || card.state === "learning") return "unstable";
  if (avg === null) return "unstable";
  if (avg < 2.5) return "unstable";
  if (avg < 4) return "growing";
  if ((card.lapses ?? 0) <= 1) return "stable";
  return "growing";
}

/**
 * @param {import("./store.mjs").Store} store
 * @param {{now?: Date, windowDays?: number, project?: string|null}} opts
 */
export function coachStatus(store, opts = {}) {
  const now = opts.now ?? new Date();
  const windowDays = opts.windowDays ?? 30;
  const project = opts.project ?? null;
  const since = now.getTime() - windowDays * 86400000;
  const inWindow = (log) => {
    const when = toDate(log.reviewedAt).getTime();
    return when >= since && when <= now.getTime() && (log.project ?? null) === project;
  };
  const reviews = store.reviews.filter(inWindow);
  const cards = store.listCards().filter((card) => cardInProject(card, project) && !store.deleted.has(card.id));

  // 首轮通过率：每张卡历史上第一次复习落在窗口内。
  const allReviews = [...store.reviews].sort((a, b) => toDate(a.reviewedAt) - toDate(b.reviewedAt));
  const firstByCard = new Map();
  for (const log of allReviews) if (!firstByCard.has(log.cardId)) firstByCard.set(log.cardId, log);
  const firsts = [...firstByCard.values()].filter(inWindow);
  const passed = firsts.filter((log) => log.rating >= 3).length;
  const firstReviewPassRate = firsts.length ? Math.round((passed / firsts.length) * 100) / 100 : null;

  const blindSpots = [];
  for (const card of cards) {
    const avg = averageRecent(store, card.id, 5);
    const count = reviewsOfCard(store, card.id).filter(inWindow).length;
    if (count === 0) continue;
    if ((avg !== null && avg < 2.5) || (card.lapses ?? 0) > 0) {
      blindSpots.push({
        cardId: card.id,
        front: card.front,
        avg: avg === null ? null : Math.round(avg * 100) / 100,
        lapses: card.lapses ?? 0,
        reviews: count,
      });
    }
  }
  blindSpots.sort((a, b) => (a.avg ?? 0) - (b.avg ?? 0));

  const errorTypes = {};
  for (const log of reviews) {
    if (log.errorType) errorTypes[log.errorType] = (errorTypes[log.errorType] ?? 0) + 1;
  }

  const mastery = { unstable: 0, growing: 0, stable: 0 };
  for (const card of cards) mastery[masteryOf(store, card)] += 1;

  const days = [];
  for (let i = windowDays - 1; i >= 0; i -= 1) {
    const date = new Date(now.getTime() - i * 86400000);
    const key = dayKey(date, store.config.dayStartHour ?? 4);
    const dayReviews = reviews.filter(
      (log) => dayKey(toDate(log.reviewedAt), store.config.dayStartHour ?? 4) === key,
    );
    days.push({
      date: key,
      reviews: dayReviews.length,
      passed: dayReviews.filter((log) => log.rating >= 3).length,
    });
  }

  return {
    windowDays,
    project,
    since: localIso(new Date(since)),
    reviews: reviews.length,
    firstReviewPassRate,
    blindSpots: blindSpots.slice(0, 10),
    errorTypes,
    mastery,
    days,
  };
}

export { MASTERY };

/**
 * 学习目标进度（只读派生，M1）：目标不改变到期口径，只在队列/今日页展示。
 * @param {import("./store.mjs").Store} store
 * @param {{now?: Date}} [opts]
 */
export function goalStatus(store, opts = {}) {
  const goal = store.config.goals ?? null;
  if (!goal) return null;
  const now = opts.now ?? new Date();
  const scope = goal.scope ?? null;
  const cards = store.listCards().filter((card) => (card.project ?? null) === scope);
  const since = now.getTime() - 7 * 86400000;
  const doneThisWeek = new Set(
    store.reviews
      .filter((log) => (log.project ?? null) === scope && toDate(log.reviewedAt).getTime() >= since)
      .map((log) => log.cardId),
  ).size;
  const dueInScope = cards.filter((card) => card.state !== "new" && toDate(card.due) <= now).length;
  let daysLeft = null;
  if (goal.target) {
    const target = new Date(`${goal.target}T00:00:00`);
    if (!Number.isNaN(target.getTime())) {
      daysLeft = Math.ceil((target.getTime() - now.getTime()) / 86400000);
    }
  }
  return {
    title: goal.title,
    target: goal.target ?? null,
    scope: goal.scope ?? null,
    daysLeft,
    cards: cards.length,
    doneThisWeek,
    dueInScope,
  };
}
