// 时间口径：ISO 本地时间（带偏移）+ dayStartHour 的“自然日”换算。
// 说明：以进程所在时区为准（Windows 与 WSL 各自计算），测试里注入 Date。

const pad = (value) => String(value).padStart(2, "0");

/** @param {Date} date */
export function localOffsetMinutes(date) {
  // getTimezoneOffset 返回 UTC - local（分钟），取反得到本地相对 UTC 的偏移。
  return -date.getTimezoneOffset();
}

/** 本地时间 + 偏移的 ISO 字符串，例如 2026-12-09T21:00:00+08:00 */
export function localIso(date = new Date()) {
  const offset = localOffsetMinutes(date);
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** @param {string|Date} value @returns {Date} */
export function toDate(value) {
  if (value instanceof Date) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`invalid date: ${value}`);
  return date;
}

/**
 * 安全判断一个日期字符串/Date 是否可解析（不抛异常）。
 * 用于外部可损坏的 JSONL 重放与只读统计：坏值应被忽略或回退，不能拖垮整个今日视图。
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidDate(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime());
  if (typeof value !== "string" || value.length === 0) return false;
  return Number.isFinite(Date.parse(value));
}

/** 按 dayStartHour 切分自然日，返回 YYYY-MM-DD。 */
export function dayKey(value = new Date(), dayStartHour = 4) {
  const date = toDate(value);
  const shifted = new Date(date.getTime() - dayStartHour * 3600_000);
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}

/** 某个自然日的起点（本地时区）。 */
export function startOfDay(key, dayStartHour = 4) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, dayStartHour, 0, 0, 0);
}

/** 今天（按 dayStartHour）的起点。 */
export function startOfToday(now = new Date(), dayStartHour = 4) {
  return startOfDay(dayKey(now, dayStartHour), dayStartHour);
}

/** 相对时间描述，给收尾摘要与队列用。 */
export function relativeDue(dueIso, now = new Date()) {
  const due = toDate(dueIso);
  const diffMs = due.getTime() - now.getTime();
  if (diffMs <= 0) return "现在";
  const hours = diffMs / 3600_000;
  if (hours < 24) return "今天";
  const days = Math.round(hours / 24);
  if (days === 1) return "明天";
  if (days <= 3) return "三天内";
  if (days <= 7) return "一周内";
  return `${days} 天后`;
}
