// 目标剩余天数：单一口径（目标日 00:00 起算、向上取整、不小于 0）。
// 唯一实现：today / stage / status 都从这里取，避免同日两处差 1 天（BUG-91）。

const DAY_MS = 86_400_000;

/**
 * @param {string|null|undefined} target YYYY-MM-DD
 * @param {Date} now
 * @returns {number|null}
 */
export function daysLeftFor(target, now = new Date()) {
  if (!target) return null;
  const at = new Date(target + "T00:00:00");
  if (Number.isNaN(at.getTime())) return null;
  return Math.max(0, Math.ceil((at.getTime() - now.getTime()) / DAY_MS));
}
