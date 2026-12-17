// 教练状态（只读派生）：盲区、首轮通过率、错题类型、掌握度、按天趋势。
// 全部由 cards + reviews 聚合，不落新表（DESIGN §9.1）。

import { evidenceTier, isExternalSource } from "./cards.mjs";
import { pageHealth } from "./pages.mjs";
import { cardInProject } from "./queue.mjs";
import { dayKey, localIso, startOfToday, toDate } from "./time.mjs";
import { daysLeftFor } from "./goal-days.mjs";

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

  // 来源可靠性：自评来源的卡越多，判分的「事实锚点」越少，需要提醒补真实资料。
  const sourceQuality = {
    self: 0,
    local: 0,
    external: 0,
    externalVerified: 0,
    externalUnverified: 0,
    unknown: 0,
    cardsWithCriteria: 0,
  };
  for (const card of cards) {
    const kind = card.source?.kind ?? "self";
    if (kind === "self") sourceQuality.self += 1;
    else if (isExternalSource(kind)) sourceQuality.external += 1;
    else if (kind) sourceQuality.local += 1;
    else sourceQuality.unknown += 1;
    const tier = evidenceTier(card);
    if (tier === "external-verified") sourceQuality.externalVerified += 1;
    if (tier === "external-unverified") sourceQuality.externalUnverified += 1;
    if ((card.criteria ?? []).length > 0) sourceQuality.cardsWithCriteria += 1;
  }
  sourceQuality.total = cards.length;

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
    sourceQuality,
  };
}

export { MASTERY };

/**
 * 错题视图（只读派生，M4）：窗口内评分 ≤2 的复习，按错因/标签分组，附最近的卡面摘要。
 * 只展示"哪里卡住"，不展示分数（原则 P9）。
 * @param {import("./store.mjs").Store} store
 * @param {{project?: string|null, windowDays?: number, limit?: number, now?: Date}} [opts]
 */
export function errorView(store, opts = {}) {
  const now = opts.now ?? new Date();
  const windowDays = opts.windowDays ?? 30;
  const project = opts.project ?? null;
  const limit = opts.limit ?? 20;
  const since = now.getTime() - windowDays * 86400000;
  const inWindow = (log) =>
    toDate(log.reviewedAt).getTime() >= since &&
    toDate(log.reviewedAt).getTime() <= now.getTime() &&
    (log.project ?? null) === project;

  const logs = store.reviews
    .filter((log) => inWindow(log) && log.rating <= 2)
    .sort((a, b) => toDate(a.reviewedAt) - toDate(b.reviewedAt));
  const cards = new Map(store.listCards().map((card) => [card.id, card]));

  const byType = {};
  const byTag = {};
  for (const log of logs) {
    const card = cards.get(log.cardId);
    if (log.errorType) byType[log.errorType] = (byType[log.errorType] ?? 0) + 1;
    // project/ 前缀是项目归属标签，不是错因（与 weeklySummary 口径一致）。
    for (const tag of card?.tags ?? []) {
      if (tag.startsWith("project/")) continue;
      byTag[tag] = (byTag[tag] ?? 0) + 1;
    }
  }

  // 按卡聚合：错题页显示「×n · 上次 12-12」，不用把所有记录都搬给 UI。
  const byCardMap = new Map();
  for (const log of logs) {
    const item = byCardMap.get(log.cardId) ?? { cardId: log.cardId, count: 0, lastAt: null };
    item.count += 1;
    if (!item.lastAt || toDate(log.reviewedAt) > toDate(item.lastAt)) item.lastAt = log.reviewedAt;
    byCardMap.set(log.cardId, item);
  }

  const recent = logs
    .slice(-limit)
    .reverse()
    .map((log) => {
      const card = cards.get(log.cardId);
      return {
        cardId: log.cardId,
        front: card?.front ?? "",
        back: card?.back ?? "",
        criteria: Array.isArray(card?.criteria) ? card.criteria : [],
        source: card?.source ?? null,
        evidence: card?.evidence ?? null,
        tags: card?.tags ?? [],
        rating: log.rating,
        errorType: log.errorType ?? null,
        answerSummary: log.answerSummary ?? null,
        criteriaHit: Array.isArray(log.criteriaHit) ? log.criteriaHit : null,
        criteriaTotal: log.criteriaTotal ?? (card?.criteria ?? []).length,
        reviewedAt: log.reviewedAt,
      };
    });

  // 反思路径（2026-12-15）：同一张卡在窗口内反复卡住（低分 ≥2 次）时给出改进建议；
  // 只读输出，不自动改卡——是否拆小问题/补判据/换问法由用户确认后再 cl_add_cards。
  const suggestions = [...byCardMap.values()]
    .filter((item) => item.count >= 2)
    .sort((a, b) => b.count - a.count || String(b.lastAt ?? "").localeCompare(String(a.lastAt ?? "")))
    .slice(0, 5)
    .map((item) => ({
      cardId: item.cardId,
      front: cards.get(item.cardId)?.front ?? "",
      count: item.count,
      lastAt: item.lastAt,
      hint: `这张卡在最近 ${windowDays} 天里卡住 ${item.count} 次：先问用户卡在概念、步骤、边界还是表达，提出拆小问题 / 补判据 / 换问法的建议，用户确认后再用 cl_add_cards 改卡；不要自动改。`,
    }));

  // 诊断增强（2026-12-15）：错因/标签占比、近 7 天 vs 前 7 天趋势、下一步建议。
  const share = (map) =>
    Object.fromEntries(Object.entries(map).map(([key, count]) => [key, logs.length ? Math.round((count / logs.length) * 1000) / 1000 : 0]));
  const nowMs = now.getTime();
  const last7 = logs.filter((log) => toDate(log.reviewedAt).getTime() >= nowMs - 7 * 86400000).length;
  const prev7 = logs.filter((log) => {
    const at = toDate(log.reviewedAt).getTime();
    return at >= nowMs - 14 * 86400000 && at < nowMs - 7 * 86400000;
  }).length;
  const trend = { last7, prev7, direction: last7 > prev7 ? "up" : last7 < prev7 ? "down" : "flat" };
  const topType = Object.entries(byType).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const nextByType = {
    concept: "优先补概念：把定义、边界与反例各做成一张小卡，先用自己的话复述再对照判据。",
    step: "优先拆步骤：把流程按先后拆成小问题，逐步确认每一步的判断依据。",
    boundary: "优先补边界：为易混条件各加一张对照卡，先判断「什么时候不适用」。",
    expression: "优先练表达：先用自己的话讲一遍，再对照判据补漏，不背原文。",
  };
  let nextStep;
  if (logs.length === 0) nextStep = "窗口内没有低分记录：按当前节奏继续即可。";
  else if (suggestions.length > 0) nextStep = "先处理反复卡住的卡：向用户确认卡在哪一层，再决定拆小问题、补判据或换问法。";
  else nextStep = nextByType[topType] ?? "先看占比最高的错因，再决定下一轮重点练哪几张卡。";

  return {
    windowDays, project, total: logs.length, byType, byTag, byCard: [...byCardMap.values()], recent, suggestions,
    byTypeShare: share(byType),
    byTagShare: share(byTag),
    trend,
    nextStep,
  };
}

/**
 * 学习目标进度（只读派生，M1）：目标不改变该复习的口径，只在队列/今日页展示。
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
  const weekReviews = store.reviews.filter(
    (log) => (log.project ?? null) === scope && toDate(log.reviewedAt).getTime() >= since,
  );
  const doneThisWeek = new Set(weekReviews.map((log) => log.cardId)).size;
  const doneWeekReviews = weekReviews.length;
  const dueInScope = cards.filter((card) => card.state !== "new" && toDate(card.due) <= now).length;
  const daysLeft = daysLeftFor(goal.target, now);
  return {
    title: goal.title,
    target: goal.target ?? null,
    scope: goal.scope ?? null,
    daysLeft,
    cards: cards.length,
    doneThisWeek,
    doneWeekReviews,
    dueInScope,
  };
}

/**
 * 周摘要（M4，只读）：近 7 天复习量、新增卡、弱项标签、按天分布与建议。
 * 只派生，不落盘；口径与 coach_status 一致（不展示分数）。
 * @param {import("./store.mjs").Store} store
 * @param {{now?: Date, project?: string|null}} [opts]
 */
export function weeklySummary(store, opts = {}) {
  const now = opts.now ?? new Date();
  const project = opts.project === undefined ? undefined : opts.project ?? null;
  const dayStartHour = store.config.dayStartHour ?? 4;
  const since = now.getTime() - 7 * 86400000;
  const inProject = (value) => project === undefined || (value ?? null) === project;
  const allCards = new Set();
  const learnCardSet = new Set();
  const reviewCardSet = new Set();
  const byDay = new Map();
  const weakTags = new Map();
  let reviewLogCount = 0;
  let learnLogCount = 0;
  let weakReviews = 0;
  for (const log of store.reviews ?? []) {
    if (!inProject(log.project)) continue;
    const atMs = toDate(log.reviewedAt).getTime();
    if (!(atMs >= since)) continue;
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
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = new Date(now.getTime() - i * 86400000);
    const key = dayKey(day, dayStartHour);
    const entry = byDay.get(key);
    days.push({
      date: key,
      reviewed: entry ? entry.cards.size : 0,
      learned: entry ? entry.learnCards.size : 0,
      reviewedOnly: entry ? entry.reviewCards.size : 0,
      again: entry ? entry.again : 0,
    });
  }
  const newCards = store
    .listCards()
    .filter((card) => inProject(card.project) && toDate(card.createdAt ?? card.due).getTime() >= since).length;
  // 近 7 天收尾的会话轮数：按 finishedAt 落在窗口内、且属于当前项目计数（进行中的会话不计）。
  let sessionCount = 0;
  for (const session of store.sessionSnapshots?.() ?? []) {
    if (!inProject(session.project)) continue;
    const finishedMs = session.finishedAt ? toDate(session.finishedAt).getTime() : NaN;
    if (Number.isFinite(finishedMs) && finishedMs >= since && finishedMs <= now.getTime()) sessionCount += 1;
  }
  const total = allCards.size;
  const learnCards = learnCardSet.size;
  const reviewCards = reviewCardSet.size;
  const recommendations = [];
  if (total === 0) recommendations.push("这周还没复习；从 3 张该复习的卡开始就够了。");
  else if ([...weakTags.values()].some((count) => count >= 2)) {
    recommendations.push(`弱项集中在「${[...weakTags.entries()].sort((a, b) => b[1] - a[1])[0][0]}」，下周优先复习。`);
  } else recommendations.push("这周比较均匀；保持节奏即可。");
  const health = opts.health ?? pageHealth(store, {
    project: project === undefined ? undefined : project,
    now,
  });
  return {
    since: localIso(new Date(since)),
    days,
    totals: {
      reviews: reviewLogCount,
      cards: reviewCards,
      learnedReviews: learnLogCount,
      learnedCards: learnCards,
      allCards: total,
      newCards,
      weakReviews,
      sessions: sessionCount,
    },
    maintenance: {
      orphanPages: health.totals.orphanPages,
      brokenLinks: health.totals.brokenLinks,
      stalePages: health.totals.stalePages,
      orphanCards: health.totals.orphanCards,
      drafts: health.totals.drafts,
    },
    weakTags: [...weakTags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tag, count]) => ({ tag, count })),
    recommendations,
  };
}

/**
 * 每日提醒（M4）：每天至多投递一次；可静音；空库不打扰。
 * 只由配置 + 队列派生；投递记录写 reminders.jsonl（不重写历史）。
 * @param {import("./store.mjs").Store} store
 * @param {{now?: Date, project?: string|null}} [opts]
 * @returns {{ok: boolean, reason?: "silent"|"already"|"empty", day?: string, due?: number, overdue?: number, newQuotaLeft?: number, newAvailable?: number, newLearnable?: number, goal?: object|null}}
 */
export function reminderCheck(store, opts = {}) {
  const now = opts.now ?? new Date();
  const project = opts.project === undefined ? undefined : opts.project ?? null;
  const config = store.config;
  if (config.reminder?.enabled === false) return { ok: false, reason: "silent" };
  const day = dayKey(now, config.dayStartHour ?? 4);
  if (store.reminderLog().some((item) => item?.day === day)) return { ok: false, reason: "already" };
  const dayStartHour = config.dayStartHour ?? 4;
  const cards = store.listCards().filter((card) => project === undefined || (card.project ?? null) === project);
  const dueCards = cards.filter((card) => card.state !== "new" && toDate(card.due) <= now);
  const overdue = dueCards.filter((card) => toDate(card.due) < startOfToday(now, dayStartHour)).length;
  const introducedToday = new Set(
    store.reviews
      .filter((log) => log.reviewKind === "learn" && dayKey(log.reviewedAt, dayStartHour) === day)
      .map((log) => log.cardId),
  ).size;
  const newQuotaLeft = Math.max(0, (config.newPerDay ?? 5) - introducedToday);
  const newAvailable = cards.filter((card) => card.state === "new").length;
  const newLearnable = Math.min(newQuotaLeft, newAvailable);
  if (dueCards.length === 0 && newLearnable === 0) return { ok: false, reason: "empty" };
  const reminder = { day, at: localIso(now), project: project ?? null, due: dueCards.length, overdue, newQuotaLeft, newAvailable, newLearnable };
  store.appendReminder(reminder);
  return { ok: true, ...reminder, goal: goalStatus(store, { now }) };
}
