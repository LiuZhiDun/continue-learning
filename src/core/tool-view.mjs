// cl_* 工具渲染用的数据归一：cl_today（flat）、cl_goal（today 嵌套）、cl_review_queue（new 嵌套）读同一口径。
export function queueSummary(value = {}) {
  const today = value.today && typeof value.today === "object" ? value.today : value;
  const due = value.due ?? today.due ?? {};
  const fresh = value.new ?? {};
  const freshQuota = fresh.learnable ?? fresh.quotaLeft ?? today.newLearnable ?? today.newAvailable ?? today.newQuota ?? 0;
  const streakDays = (value.streak ?? today.streak)?.days ?? 0;
  const hasProgress =
    value.createdToday !== undefined ||
    today.createdToday !== undefined ||
    value.pagesCreatedToday !== undefined ||
    today.pagesCreatedToday !== undefined;
  const progress = hasProgress
    ? {
        createdToday: value.createdToday ?? today.createdToday ?? 0,
        pagesCreatedToday: value.pagesCreatedToday ?? today.pagesCreatedToday ?? 0,
      }
    : null;
  const reviewedToday = value.todayDone ?? value.reviewedToday ?? today.todayDone ?? today.reviewedToday ?? 0;
  const reviewedCardsToday = value.reviewedCardsToday ?? today.reviewedCardsToday ?? null;
  const goal = value.goal ?? today.goal ?? null;
  const newQuota = fresh.quotaLeft ?? today.newQuota ?? null;
  const newAvailable = fresh.available ?? today.newAvailable ?? null;
  const remainingCap = fresh.remainingCap ?? today.remainingCap ?? null;
  const reason = value.reason ?? today.reason ?? null;
  return { due, freshQuota, newQuota, newAvailable, remainingCap, reason, streakDays, progress, reviewedToday, reviewedCardsToday, goal };
}

/** 今日回忆回执：次数与去重卡数分开写；旧载荷没有去重字段时只报次数，不推断卡数。 */
export function formatReviewReceipt(summary = {}) {
  const events = Number.isFinite(summary.reviewedToday) ? summary.reviewedToday : 0;
  const cards = summary.reviewedCardsToday;
  return cards == null ? `今天已复习 ${events} 次` : `今天已复习 ${events} 次（去重 ${cards} 张卡）`;
}

const EXPORT_FILE_PREVIEW_LIMIT = 4;

/** 本次导出是否真的没有写入任何文件（只认写盘清单，缺清单不轻易断言）。 */
export function isExportNoop(result = {}) {
  const pages = result.pages ?? 0;
  const conflicts = result.conflicts?.length ?? 0;
  const removed = result.removed?.length ?? 0;
  return pages === 0 && conflicts === 0 && removed === 0 && Array.isArray(result.bundleFiles) && result.bundleFiles.length === 0;
}

/** 列出本次实际写出的附属文件（根文件 / assets / .cards / manifest），只展示前几个避免提示过长。 */
function describeBundleFiles(files) {
  const shown = files.slice(0, EXPORT_FILE_PREVIEW_LIMIT).join("、");
  const more = files.length > EXPORT_FILE_PREVIEW_LIMIT ? " 等" : "";
  return `${files.length} 个（${shown}${more}）`;
}

/**
 * cl_page_export 的 panelHint：只有页面、冲突/回收与附属文件全都没有写入时才说「无需导出」；
 * 附属文件来自导出器返回的真实写盘清单 bundleFiles，避免「页面全跳过但根文件/卡片文件已写入」时误报未写入。
 */
export function formatExportHint(result = {}) {
  const pages = result.pages ?? 0;
  const skipped = result.skipped?.length ?? 0;
  const conflicts = result.conflicts?.length ?? 0;
  const removed = result.removed?.length ?? 0;
  const bundleFiles = Array.isArray(result.bundleFiles) ? result.bundleFiles : [];
  if (isExportNoop(result)) {
    const detail = skipped > 0 ? `跳过 ${skipped} 页（没有需要写入的变化）` : "没有可导出的页面或变化";
    return `无需导出：${detail}，未写入任何文件；不用重复调用 cl_page_export。`;
  }
  const parts = [`写出 ${pages} 页`];
  if (skipped) parts.push(`跳过 ${skipped} 页`);
  if (conflicts) parts.push(`冲突 ${conflicts} 处（已备份，未覆盖）`);
  if (removed) parts.push(`回收旧投影 ${removed} 个`);
  if (bundleFiles.length) parts.push(`更新附属文件 ${describeBundleFiles(bundleFiles)}`);
  return `导出完成：${parts.join("，")}；面板「知识库 → 页面/健康」会自动刷新。`;
}
