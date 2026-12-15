// cl_* 工具渲染用的数据归一：cl_today（flat）、cl_goal（today 嵌套）、cl_review_queue（new 嵌套）读同一口径。
export function queueSummary(value = {}) {
  const today = value.today && typeof value.today === "object" ? value.today : value;
  const due = value.due ?? today.due ?? {};
  const fresh = value.new ?? {};
  const freshQuota = fresh.learnable ?? fresh.quotaLeft ?? today.newLearnable ?? today.newAvailable ?? today.newQuota ?? 0;
  const streakDays = (value.streak ?? today.streak)?.days ?? 0;
  const hasProgress = value.createdToday !== undefined || value.notesToday !== undefined || today.createdToday !== undefined || today.notesToday !== undefined;
  const progress = hasProgress
    ? { createdToday: value.createdToday ?? today.createdToday ?? 0, notesToday: value.notesToday ?? today.notesToday ?? 0 }
    : null;
  const reviewedToday = value.todayDone ?? value.reviewedToday ?? today.todayDone ?? today.reviewedToday ?? 0;
  const goal = value.goal ?? today.goal ?? null;
  return { due, freshQuota, streakDays, progress, reviewedToday, goal };
}
