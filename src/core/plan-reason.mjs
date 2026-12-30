// 今日安排的“为什么是这些张”：把新卡额度、库内库存、每日总上限分别说清。
// 只解释已有数值，不参与额度计算，也不改变队列、调度或任何状态。

/**
 * @param {{dueTotal?: number, newQuota?: number, newAvailable?: number, newLearnable?: number, remainingCap?: number, newPerDay?: number}} v
 * @returns {string}
 */
export function describeTodayReason(v = {}) {
  const dueTotal = Math.max(0, v.dueTotal ?? 0);
  const newQuota = Math.max(0, v.newQuota ?? 0);
  const newAvailable = Math.max(0, v.newAvailable ?? 0);
  const newLearnable = Math.max(0, v.newLearnable ?? 0);
  const remainingCap = Math.max(0, v.remainingCap ?? 0);
  const newPerDay = Math.max(0, v.newPerDay ?? 0);

  const parts = [];
  if (dueTotal > 0) parts.push(`该复习 ${dueTotal} 张`);
  if (newLearnable > 0) {
    parts.push(`新卡还能学 ${newLearnable} 张`);
  } else if (newQuota === 0) {
    const quotaGap = newPerDay === 0 ? "每天的新卡额度设为 0，暂未开放新卡" : "今天的新卡额度已用完";
    parts.push(newAvailable === 0 ? `${quotaGap}，库里也没有待学的新卡` : quotaGap);
  } else if (newAvailable === 0) {
    parts.push(`库里没有待学的新卡（新卡额度还剩 ${newQuota} 张）`);
  }
  if (remainingCap === 0) parts.push("今日已到上限");

  let reason = parts.length ? parts.join(" · ") : "今天没有该复习的卡，按自己的节奏来";
  if (newLearnable === 0) {
    if (newPerDay === 0) {
      reason += "；想先听讲解，可以直接说「先学一个新主题」，确认懂了再按需收成卡。";
    } else if (remainingCap === 0) {
      reason += "；今天先到这里，明天再来就好。想先听讲解，可以直接说「先学一个新主题」，懂不懂都不急着收成卡。";
    } else if (newQuota === 0) {
      reason += "；今天可以先听一个新主题的讲解，确认懂了再按需收成卡，明天的新卡额度会重新计算。";
    } else {
      reason += "；想先听讲解，可以直接说「先学一个新主题」，确认懂了再收成卡一起回忆。";
    }
  }
  return reason;
}
