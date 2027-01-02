// 上下文快照：会话开始注入一次，≤300 字，减少每轮重复读状态（DESIGN §18）。
import { buildToday } from "./today.mjs";
import { buildStageReview } from "./stage.mjs";
import { goalStatus } from "./status.mjs";
import { projectMatches } from "../contracts.mjs";

const LIMIT = 300;
const OMITTED_SUFFIX = "；…（已省略，完整内容用 cl_today / cl_stage_review）";

function fitParts(parts, limit = LIMIT) {
  const full = parts.join("；");
  if (full.length <= limit) return { text: full, truncated: false, omittedParts: 0 };
  const kept = [];
  for (const part of parts) {
    const next = [...kept, part].join("；");
    if (next.length + OMITTED_SUFFIX.length > limit) break;
    kept.push(part);
  }
  if (kept.length) {
    return { text: `${kept.join("；")}${OMITTED_SUFFIX}`, truncated: true, omittedParts: parts.length - kept.length };
  }
  // 单句就超出预算时，也只在完整句末截断，不把半句当成事实输出。
  const raw = parts[0] ?? full;
  let cut = Math.max(0, limit - 2);
  for (const mark of ["。", "；", ".", ";"]) {
    const index = raw.lastIndexOf(mark, limit - 2);
    if (index >= 10) {
      cut = index + 1;
      break;
    }
  }
  return { text: `${raw.slice(0, cut)}…`, truncated: true, omittedParts: parts.length };
}

/**
 * @param {import("./store.mjs").Store} store
 * @param {{project?: string|null, now?: Date}} opts
 */
export function buildContextBrief(store, { project = null, now = new Date() } = {}) {
  const today = buildToday(store, { project, now });
  const stage = buildStageReview(store, { project, now, dayStartHour: store.config.dayStartHour ?? 4 });
  const goal = goalStatus(store, { now, project });
  const scopedGoal = goal;
  const reviews = (store.reviews ?? []).filter((review) => projectMatches(review.project, project));
  const last = [...reviews].reverse().find((review) => review.answerSummary && review.cardId);
  const lastCard = last ? store.getCard(last.cardId) : null;

  const parts = [];
  const newLearnable = today.newLearnable ?? 0;
  const newReason = newLearnable > 0
    ? ""
    : `（新卡额度还剩 ${today.newQuota ?? 0} 张、库内待学 ${today.newAvailable ?? 0} 张、每日总上限还剩 ${today.remainingCap ?? 0} 次）`;
  parts.push(`今天：该复习 ${today.due?.total ?? 0} 张 · 新卡可学 ${newLearnable} 张${newReason} · 建议 ${today.planned ?? 0} 张 · 约 ${today.minutes ?? 0} 分钟`);
  if (scopedGoal?.daysLeft !== null && scopedGoal?.daysLeft !== undefined) parts.push(`目标「${scopedGoal.title}」剩 ${scopedGoal.daysLeft} 天`);
  if (stage.next) parts.push(`下一步：${stage.next}`);
  if (lastCard) parts.push(`上次：${String(lastCard.front ?? "").slice(0, 24)}${last.answerSummary ? `（${String(last.answerSummary).slice(0, 20)}）` : ""}`);
  if (stage.weakest?.length) parts.push(`近 ${stage.windowDays} 天常卡：${stage.weakest.map((item) => item.front).join(" / ")}`);
  parts.push(`连续 ${today.streak?.current ?? 0} 天 · 近 ${stage.windowDays ?? 14} 天回忆过 ${stage.reviewed ?? 0} 张（${stage.reviewedEvents ?? stage.reviewed ?? 0} 次）`);

  const fitted = fitParts(parts, LIMIT);
  return {
    text: fitted.text,
    parts,
    truncated: fitted.truncated,
    omittedParts: fitted.omittedParts,
  };
}
