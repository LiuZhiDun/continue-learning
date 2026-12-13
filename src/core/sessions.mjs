// 会话状态机：start → next → record → finish；跳过/重出；会话级去重。
// M0 会话只存内存，进程重启后旧 sessionId 返回 E_NOT_FOUND（见 M0-SPEC §7）。

import {
  ERROR_CODES,
  MODE_LIMITS,
  MODES,
  REVIEW_KINDS,
  assertRating,
  assertString,
  fail,
  normalizeProject,
  truncate,
} from "../contracts.mjs";
import { buildQueue } from "./queue.mjs";
import { patchConfig } from "./config.mjs";
import { cardView } from "./cards.mjs";
import { scheduleCard } from "./fsrs.mjs";
import { localIso, toDate } from "./time.mjs";
import { newId } from "./store.mjs";

const MAX_RETRY = 2;
const SHORT_REVIEW_MS = 30 * 60 * 1000;

/** 30 分钟内刚复习过的卡再次出现，标记为「短复习」，让 agent 换一种问法而不是当新卡判分。 */

function normalizeCriteriaHit(value, total) {
  if (!Array.isArray(value)) fail(ERROR_CODES.VALIDATE, "criteriaHit 必须是数组（命中判据的下标，从 0 开始）");
  const seen = new Set();
  for (const item of value) {
    if (!Number.isInteger(item) || item < 0) fail(ERROR_CODES.VALIDATE, "criteriaHit 只能是非负整数下标");
    if (total > 0 && item >= total) fail(ERROR_CODES.VALIDATE, `criteriaHit 下标 ${item} 超出这张卡的判据数（${total} 条）`);
    seen.add(item);
  }
  return [...seen].sort((a, b) => a - b);
}

function shortReviewFlag(card, now) {
  if (!card?.lastReview || !card?.reps) return {};
  const last = toDate(card.lastReview);
  if (!last) return {};
  const delta = now.getTime() - last.getTime();
  if (delta < 0 || delta > SHORT_REVIEW_MS) return {};
  return { shortReview: true, lastReviewAt: card.lastReview };
}

export class Sessions {
  /** @param {{store: ReturnType<import("./store.mjs").Store>, now?: () => Date, scheduler?: object}} opts */
  constructor({ store, now = () => new Date(), scheduler }) {
    this.store = store;
    this.now = now;
    this.scheduler = scheduler;
    /** @type {Map<string, object>} */
    this.sessions = new Map();
  }

  create({ mode = "standard", limit, project, method, tags = null } = {}) {
    if (!MODES.includes(mode)) fail(ERROR_CODES.VALIDATE, `mode 必须是 ${MODES.join("/")}`);
    const resolvedLimit = limit ?? MODE_LIMITS[mode];
    if (!Number.isInteger(resolvedLimit) || resolvedLimit < 1 || resolvedLimit > 50) {
      fail(ERROR_CODES.VALIDATE, "limit 必须是 1–50 的整数");
    }
    const session = {
      id: newId(),
      mode,
      limit: resolvedLimit,
      project: normalizeProject(project),
      method: method ? assertString(method, "method", { max: 40 }) : undefined,
      tags: Array.isArray(tags) && tags.length ? tags.map(String) : null,
      startedAt: localIso(this.now()),
      state: "active",
      seen: new Set(),
      reviewed: new Set(),
      served: null,
      retryCount: 0,
      covered: [],
      ratings: [],
      finishedAt: null,
    };
    this.sessions.set(session.id, session);
    return {
      sessionId: session.id,
      mode: session.mode,
      limit: session.limit,
      project: session.project,
      startedAt: session.startedAt,
    };
  }

  get(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) fail(ERROR_CODES.NOT_FOUND, "会话不存在（可能已重启或已结束）");
    return session;
  }

  next({ sessionId, skip = false, retry = false } = {}) {
    const session = this.get(sessionId);
    if (session.state !== "active") fail(ERROR_CODES.STATE, "会话已结束");
    if (session.reviewed.size >= session.limit) {
      return { done: true, reason: "达到本轮数量", cardsReviewed: session.reviewed.size };
    }

    if (skip && session.served) {
      session.seen.add(session.served.id);
      session.served = null;
      session.retryCount = 0;
    }
    if (retry && session.served) {
      if (session.retryCount >= MAX_RETRY) {
        session.seen.add(session.served.id);
        session.served = null;
        session.retryCount = 0;
        return { done: true, reason: "连续重出已达上限，按跳过处理" };
      }
      session.retryCount += 1;
      return { done: false, card: cardView(session.served), remaining: session.limit - session.reviewed.size };
    }
    if (session.served) {
      fail(ERROR_CODES.STATE, "上一张卡还没评分；要跳过用 skip:true，要结束用 cl_finish_session");
    }

    const queue = buildQueue(this.store, {
      now: this.now(),
      project: session.project,
      mode: session.mode,
      limit: session.limit - session.reviewed.size,
      excludeIds: new Set([...session.seen, ...session.reviewed]),
      tags: session.tags,
    });
    const card = queue.items[0];
    if (!card) {
      return {
        done: true,
        reason: queue.capped ? "今日配额已用完" : "当前没有可取的卡",
        remaining: 0,
      };
    }
    session.served = card;
    session.retryCount = 0;
    return {
      done: false,
      card: { ...cardView(card), ...shortReviewFlag(card, this.now()) },
      remaining: session.limit - session.reviewed.size,
    };
  }

  review({
    sessionId,
    cardId,
    rating,
    reviewKind,
    durationMs,
    answerSummary,
    criteriaHit,
    method,
    confidence,
    errorType,
  } = {}) {
    const session = this.get(sessionId);
    if (session.state !== "active") fail(ERROR_CODES.STATE, "会话已结束");
    // cardId 可省略：默认本轮当前出题卡（D67）；显式传入时必须是当前卡。
    const targetCardId = cardId ?? session.served?.id;
    if (!targetCardId) fail(ERROR_CODES.VALIDATE, "cardId 必填（或先调用 cl_next_card 出题）");
    if (session.served?.id !== targetCardId) {
      fail(ERROR_CODES.STATE, "这张卡不是当前出题卡；先调用 cl_next_card");
    }
    cardId = targetCardId;
    if (session.reviewed.has(cardId)) fail(ERROR_CODES.STATE, "这张卡本轮已评过分");
    const card = this.store.getCard(cardId);
    if (!card) fail(ERROR_CODES.NOT_FOUND, "卡片不存在或已被删除");
    if (this.store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未记录复习");

    const value = assertRating(rating);
    if (reviewKind !== undefined && !REVIEW_KINDS.includes(reviewKind)) {
      fail(ERROR_CODES.VALIDATE, `reviewKind 必须是 ${REVIEW_KINDS.join("/")}`);
    }
    const inferredKind = reviewKind ?? (card.reps === 0 ? "learn" : card.state === "relearning" ? "relearn" : "review");
    const now = this.now();
    const schedule = scheduleCard(card, now, value, this.scheduler);
    const nextCard = {
      ...card,
      ...schedule.card,
      updatedAt: localIso(now),
      ratingSum: (card.ratingSum ?? 0) + value,
      ratingCount: (card.ratingCount ?? 0) + 1,
    };
    if (nextCard.sessionId === undefined) delete nextCard.sessionId;

    const log = {
      v: 1,
      id: newId(),
      cardId,
      sessionId,
      project: card.project ?? null,
      reviewedAt: localIso(now),
      rating: value,
      reviewKind: inferredKind,
      ...(method || session.method ? { method: method ?? session.method } : {}),
      ...(Number.isFinite(durationMs) ? { durationMs: Math.max(0, Math.round(durationMs)) } : { durationMs: 0 }),
      dayStartHour: this.store.config.dayStartHour ?? 4,
      stabilityBefore: card.stability,
      elapsedDaysBefore: card.elapsedDays,
      answerSummary: answerSummary ? truncate(assertString(answerSummary, "answerSummary", { max: 200, required: false }), 200) : "",
      // 判分审计（P0）：记下这次命中了哪几条判据，面板可显示「覆盖 2/3 条」。
      ...(criteriaHit !== undefined ? { criteriaHit: normalizeCriteriaHit(criteriaHit, (card.criteria ?? []).length) } : {}),
      criteriaTotal: (card.criteria ?? []).length,
      source: card.source,
      ...(confidence !== undefined ? { confidence } : {}),
      ...(errorType !== undefined ? { errorType } : {}),
    };
    if (confidence !== undefined && (!Number.isInteger(confidence) || confidence < 1 || confidence > 3)) {
      fail(ERROR_CODES.VALIDATE, "confidence 只能是 1–3");
    }
    if (errorType !== undefined && value > 2) {
      fail(ERROR_CODES.VALIDATE, "errorType 只用于 rating ≤ 2");
    }

    this.store.appendReview(log);
    try {
      this.store.appendCardEvent(nextCard, "card_updated");
    } catch (error) {
      this.store.cards.set(card.id, card);
      throw error;
    }

    session.reviewed.add(cardId);
    session.seen.add(cardId);
    session.served = null;
    session.covered.push(truncate(card.front, 80));
    session.ratings.push(value);
    session.retryCount = 0;

    return {
      nextDue: schedule.card.due,
      intervalDays: schedule.intervalDays,
      state: schedule.card.state,
      reps: schedule.card.reps,
    };
  }

  finish({ sessionId, abandoned = false } = {}) {
    const session = this.get(sessionId);
    if (session.state !== "active") fail(ERROR_CODES.STATE, "会话已结束");
    session.state = abandoned ? "abandoned" : "completed";
    session.finishedAt = localIso(this.now());
    if (!this.store.config.readOnly) {
      try {
        patchConfig(this.store, {
          loop: {
            ...(this.store.config.loop ?? {}),
            lastFinishAt: session.finishedAt,
            lastFinishProject: session.project ?? null,
            finishedProjects: [...new Set([...(this.store.config.loop?.finishedProjects ?? []), session.project].filter(Boolean))],
          },
        });
      } catch {
        // 进度记录失败不影响收尾本身。
      }
    }

    const reviews = [...session.reviewed]
      .map((id) => this.store.cardReviews(id).at(-1))
      .filter(Boolean);
    const weak = reviews
      .filter((log) => log.rating <= 2)
      .map((log) => {
        const card = this.store.getCard(log.cardId);
        const tag = card?.tags?.find((item) => !item.startsWith("project/"));
        return tag ?? truncate(card?.front ?? "", 16);
      });
    const weakPoints = [...new Set(weak)].slice(0, 3);

    const lowest = reviews.slice().sort((a, b) => a.rating - b.rating)[0];
    const lowestCard = lowest ? this.store.getCard(lowest.cardId) : null;
    const seed = lowestCard
      ? `下次回来，先想想：${truncate(lowestCard.front, 60)}`
      : "下次回来，先过一遍今天记下的。";

    const nextDue = this.store
      .listCards()
      .filter((card) => card.state !== "new")
      .map((card) => toDate(card.due).getTime())
      .sort((a, b) => a - b)[0];

    return {
      cardsCovered: session.covered,
      weakPoints,
      seed,
      nextDueAt: nextDue ? localIso(new Date(nextDue)) : null,
      reviewed: session.reviewed.size,
      abandoned: session.state === "abandoned",
    };
  }
}
