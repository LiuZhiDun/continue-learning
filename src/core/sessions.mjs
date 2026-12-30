// 会话状态机：start → next → record → finish；跳过/重出；会话级去重。
// 断点恢复（2026-12-15）：每次状态变化追加快照到 `<state>/sessions.jsonl`，启动时重放并重建 served 卡引用。
// 旧版本不认识 sessions.jsonl 会直接忽略，无需重写迁移（DESIGN §5.3/§5.5）。

import {
  ERROR_CODES,
  MODE_LIMITS,
  MODES,
  REVIEW_KINDS,
  assertRating,
  assertString,
  fail,
  projectForWrite,
  truncate,
} from "../contracts.mjs";
import { buildQueue, cardInProject } from "./queue.mjs";
import { patchConfig } from "./config.mjs";
import { cardView } from "./cards.mjs";
import { scheduleCard } from "./fsrs.mjs";
import { localIso, toDate } from "./time.mjs";
import { newId } from "./store.mjs";

const MAX_RETRY = 2;
const SHORT_REVIEW_MS = 30 * 60 * 1000;

/** 可比较的到期时间；缺失或无效 due 返回 NaN，供收尾如实标为未知而不抛错。 */
function dueTime(value) {
  if (value == null || value === "") return NaN;
  return (value instanceof Date ? value : new Date(value)).getTime();
}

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
    this.#restore();
  }

  #snapshot(session) {
    return {
      id: session.id,
      mode: session.mode,
      limit: session.limit,
      project: session.project,
      method: session.method ?? null,
      tags: session.tags ?? null,
      startedAt: session.startedAt,
      state: session.state,
      finishedAt: session.finishedAt ?? null,
      seen: [...session.seen],
      reviewed: [...session.reviewed],
      servedId: session.served?.id ?? null,
      retryCount: session.retryCount ?? 0,
      covered: [...session.covered],
      ratings: [...session.ratings],
    };
  }

  #save(session) {
    if (this.store.config?.readOnly) return;
    try {
      this.store.appendSession(this.#snapshot(session));
    } catch {
      // 快照落盘失败不影响当轮内存状态；重启恢复以最后一次成功落盘为准。
    }
  }

  #restore() {
    const snapshots = typeof this.store.sessionSnapshots === "function" ? this.store.sessionSnapshots() : [];
    for (const snap of snapshots) {
      if (!snap || typeof snap.id !== "string" || snap.id === "") continue;
      const servedId = typeof snap.servedId === "string" && snap.servedId !== "" ? snap.servedId : null;
      const served = servedId ? this.store.getCard(servedId) ?? null : null;
      this.sessions.set(snap.id, {
        id: snap.id,
        mode: snap.mode,
        limit: snap.limit,
        project: snap.project ?? null,
        method: snap.method ?? undefined,
        tags: Array.isArray(snap.tags) && snap.tags.length ? snap.tags : null,
        startedAt: snap.startedAt,
        state: snap.state === "active" ? "active" : snap.state === "abandoned" ? "abandoned" : "completed",
        seen: new Set(Array.isArray(snap.seen) ? snap.seen : []),
        reviewed: new Set(Array.isArray(snap.reviewed) ? snap.reviewed : []),
        served,
        retryCount: Number.isInteger(snap.retryCount) ? snap.retryCount : 0,
        covered: Array.isArray(snap.covered) ? snap.covered : [],
        ratings: Array.isArray(snap.ratings) ? snap.ratings : [],
        finishedAt: snap.finishedAt ?? null,
      });
    }
  }

  /** 未完成轮次（只读列表，断点恢复用）：cl_today 用它提示「上次那轮还没收尾」。 */
  unfinished(_project = undefined) {
    const list = [];
    for (const session of this.sessions.values()) {
      if (session.state !== "active") continue;
      list.push({
        sessionId: session.id,
        project: session.project,
        mode: session.mode,
        limit: session.limit,
        reviewed: session.reviewed.size,
        remaining: Math.max(0, session.limit - session.reviewed.size),
        startedAt: session.startedAt,
        currentCardId: session.served?.id ?? null,
        currentCardFront: session.served ? String(session.served.front ?? "").slice(0, 60) : null,
      });
    }
    return list.sort((a, b) => String(b.startedAt ?? "").localeCompare(String(a.startedAt ?? "")));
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
      project: projectForWrite(project),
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
    this.#save(session);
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
    if (!session) fail(ERROR_CODES.NOT_FOUND, "会话不存在（可能已结束或不在这个工作区；想看未完成轮次先调 cl_today）");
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
      this.#save(session);
    }
    if (retry && session.served) {
      if (session.retryCount >= MAX_RETRY) {
        session.seen.add(session.served.id);
        session.served = null;
        session.retryCount = 0;
        this.#save(session);
      } else {
        session.retryCount += 1;
        this.#save(session);
        return { done: false, card: cardView(session.served), remaining: session.limit - session.reviewed.size };
      }
    }
    if (session.served) {
      fail(ERROR_CODES.STATE, "上一张卡的回忆感受还没记录；要跳过用 skip:true，要结束用 cl_finish_session");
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
      this.#save(session);
      let reason = "当前没有可取的卡";
      if (queue.capped) reason = "今日配额已用完";
      else if (session.mode === "new") {
        const { quotaLeft, available, newPerDay } = queue.new;
        if (quotaLeft === 0 && newPerDay === 0) {
          reason = `每天的新卡额度设为 0，暂未开放新卡（库里待学 ${available} 张；可以先听一个新主题的讲解，确认理解后再决定是否收卡）`;
        } else if (quotaLeft === 0 && available === 0) {
          reason = "今天的新卡额度已用完，库里也没有待学的新卡（可先听一个新主题的讲解，明天的新卡额度会重新计算，或在设置里调大「每天新卡」）";
        } else if (quotaLeft === 0) {
          reason = `今天的新卡额度已用完，库里还有 ${available} 张待学新卡（可先听新主题讲解，明天再来，或在设置里调大「每天新卡」）`;
        } else if (available === 0) {
          reason = `当前没有可学的新卡：新卡额度还剩 ${quotaLeft} 张，但库里没有待学的新卡（可以先听一个新主题的讲解，确认理解后再收成卡）`;
        } else {
          reason = `当前没有可学的新卡：新卡额度还剩 ${quotaLeft} 张，库里待学 ${available} 张`;
        }
      }
      return { done: true, reason, remaining: 0 };
    }
    session.served = card;
    session.retryCount = 0;
    this.#save(session);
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
    // cardId 可省略：默认本轮当前出题卡（BUG-67）；显式传入时必须是当前卡。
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
    this.#save(session);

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
    const now = this.now();
    session.state = abandoned ? "abandoned" : "completed";
    session.finishedAt = localIso(now);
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

    this.#save(session);

    // 达标/弱项只取本轮已记录的评分：同一张卡之后可能被他轮或恢复前的记录再次复习，
    // 不能用卡片的「最后一条日志」冒充本轮结果。优先按 sessionId 对账，旧快照用 ratings 位序。
    const reviewedIds = [...session.reviewed];
    const reviews = reviewedIds.map((id, index) => {
      const own = this.store.cardReviews(id).find((log) => log.sessionId === session.id);
      if (own) return own;
      const rating = session.ratings?.[index];
      return Number.isInteger(rating) ? { cardId: id, rating } : null;
    }).filter(Boolean);
    const weak = reviews
      .filter((log) => log.rating <= 2)
      .map((log) => {
        const card = this.store.getCard(log.cardId);
        const tag = card?.tags?.find((item) => !item.startsWith("project/"));
        return tag ?? truncate(card?.front ?? "", 16);
      });
    const weakPoints = [...new Set(weak)].slice(0, 3);
    // 回忆表现与实际排期是两套事实：≥3 只是本轮达到回忆标准，不等于已排长间隔。
    // 后续归类以本轮更新后 FSRS 写入的真实 due 为准；超过 30 分钟的归后续，
    // 本轮进行中已到期的短步卡仍待再巩固，缺失或无效 due 单列未知。
    const metStandard = reviews.filter((log) => log.rating >= 3).length;
    const nextReview = reviews.map((log) => {
      const due = dueTime(this.store.getCard(log.cardId)?.due);
      if (!Number.isFinite(due)) return "unknown";
      return due - now.getTime() <= SHORT_REVIEW_MS ? "short" : "later";
    });
    const pendingShortReview = nextReview.filter((kind) => kind === "short").length;
    const scheduledNextReview = nextReview.filter((kind) => kind === "later").length;
    const unknownNextReview = nextReview.filter((kind) => kind === "unknown").length;

    const lowest = reviews.slice().sort((a, b) => a.rating - b.rating)[0];
    const lowestCard = lowest ? this.store.getCard(lowest.cardId) : null;
    const seed = lowestCard
      ? `下次回来，先想想：${truncate(lowestCard.front, 60)}`
      : "下次回来，先过一遍今天记下的。";

    const nextDue = this.store
      .listCards()
      .filter((card) => card.state !== "new" && cardInProject(card, session.project))
      .map((card) => dueTime(card.due))
      .filter(Number.isFinite)
      .sort((a, b) => a - b)[0];

    return {
      cardsCovered: session.covered,
      weakPoints,
      seed,
      nextDueAt: nextDue ? localIso(new Date(nextDue)) : null,
      reviewed: session.reviewed.size,
      passed: metStandard,
      metStandard,
      pendingShortReview,
      scheduledNextReview,
      unknownNextReview,
      abandoned: session.state === "abandoned",
    };
  }
}
