// FSRS-5.0 封装（当前 lock/安装解析为 ts-fsrs@4.7.1，默认 19 项权重；实际算法版本以依赖实测为准）。
// 内部卡用 camelCase 与 ISO 字符串；只在调用调度器时转换为 ts-fsrs 的 Card。

import { fsrs, createEmptyCard, State } from "ts-fsrs";
import { ratingToFsrs } from "../contracts.mjs";
import { localIso, toDate } from "./time.mjs";

const STATE_TO_FSRS = { new: State.New, learning: State.Learning, review: State.Review, relearning: State.Relearning };
const STATE_FROM_FSRS = {
  [State.New]: "new",
  [State.Learning]: "learning",
  [State.Review]: "review",
  [State.Relearning]: "relearning",
};

/** @param {{requestRetention?: number, w?: number[], enableFuzz?: boolean}} [opts] */
export function createScheduler(opts = {}) {
  return fsrs({
    request_retention: opts.requestRetention ?? 0.9,
    ...(Array.isArray(opts.w) && opts.w.length ? { w: opts.w } : {}),
    enable_fuzz: opts.enableFuzz ?? false,
  });
}

const defaultScheduler = createScheduler();

/** 新卡初始字段（state=new，due=now）。 */
export function emptyCardFields(now = new Date()) {
  const base = createEmptyCard(now);
  return {
    stability: base.stability,
    difficulty: base.difficulty,
    due: localIso(base.due),
    lastReview: null,
    reps: 0,
    lapses: 0,
    state: "new",
    elapsedDays: 0,
    scheduledDays: 0,
  };
}

/** @param {object} card @param {Date} now @param {number} rating 0–5 @param {object} [scheduler] */
export function scheduleCard(card, now, rating, scheduler = defaultScheduler) {
  const tsCard = {
    due: toDate(card.due),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsedDays,
    scheduled_days: card.scheduledDays,
    reps: card.reps,
    lapses: card.lapses,
    state: STATE_TO_FSRS[card.state] ?? State.New,
    last_review: card.lastReview ? toDate(card.lastReview) : undefined,
  };
  const result = scheduler.next(tsCard, now, ratingToFsrs(rating));
  const next = result.card;
  if (Number.isFinite(scheduler.scale) && scheduler.scale > 0 && scheduler.scale !== 1) {
    next.stability = Math.max(0.1, next.stability * scheduler.scale);
  }
  const nextDue = toDate(next.due);
  return {
    card: {
      stability: next.stability,
      difficulty: next.difficulty,
      due: localIso(nextDue),
      lastReview: localIso(now),
      reps: next.reps,
      lapses: next.lapses,
      state: STATE_FROM_FSRS[next.state] ?? "review",
      elapsedDays: next.elapsed_days,
      scheduledDays: next.scheduled_days,
    },
    log: result.log,
    intervalDays: Math.max(0, Math.round(((nextDue.getTime() - now.getTime()) / 86400000) * 100) / 100),
  };
}

export { defaultScheduler };
