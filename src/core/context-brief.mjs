// 上下文快照：会话开始注入一次，≤300 字，减少每轮重复读状态（DESIGN §18）。
import { buildToday } from "./today.mjs";
import { buildStageReview } from "./stage.mjs";
import { goalStatus } from "./status.mjs";

const LIMIT = 300;

/**
 * @param {import("./store.mjs").Store} store
 * @param {{project?: string|null, now?: Date}} opts
 */
export function buildContextBrief(store, { project = null, now = new Date() } = {}) {
  const today = buildToday(store, { project, now });
  const stage = buildStageReview(store, { project, now });
  const goal = goalStatus(store, { now });
  const scopedGoal = goal && (!goal.scope || goal.scope === (project ?? "default")) ? goal : null;
  const reviews = (store.reviews ?? []).filter((review) => !project || (review.project ?? "default") === project);
  const last = [...reviews].reverse().find((review) => review.answerSummary && review.cardId);
  const lastCard = last ? store.getCard(last.cardId) : null;

  const parts = [];
  const newLearnable = Math.min(today.newQuota ?? 0, today.newAvailable ?? 0);
  parts.push(`今天：该复习 ${today.due?.total ?? 0} 张 · 新卡可学 ${newLearnable} 张 · 建议 ${today.planned ?? 0} 张 · 约 ${today.minutes ?? 0} 分钟`);
  if (scopedGoal?.daysLeft !== null && scopedGoal?.daysLeft !== undefined) parts.push(`目标「${scopedGoal.title}」剩 ${scopedGoal.daysLeft} 天`);
  if (stage.next) parts.push(`下一步：${stage.next}`);
  if (lastCard) parts.push(`上次：${String(lastCard.front ?? "").slice(0, 24)}${last.answerSummary ? `（${String(last.answerSummary).slice(0, 20)}）` : ""}`);
  if (stage.weakest?.length) parts.push(`常卡：${stage.weakest.map((item) => item.front).join(" / ")}`);
  parts.push(`连续 ${today.streak?.current ?? 0} 天 · 本周已过 ${stage.reviewed ?? 0} 次`);

  let text = parts.join("；");
  if (text.length > LIMIT) text = `${text.slice(0, LIMIT - 1)}…`;
  return { text, parts, truncated: parts.join("；").length > LIMIT };
}
