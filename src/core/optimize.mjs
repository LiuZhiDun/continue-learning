// 参数拟合（M2）：用带 stabilityBefore/elapsedDaysBefore 的复习记录，拟合 stability 缩放系数。
// 目标：最小化 log-loss（预测回忆概率 vs 实际是否通过），网格搜索，确定性可测。

import { forgetting_curve } from "ts-fsrs";
import { ERROR_CODES, fail } from "../contracts.mjs";

export const MIN_SAMPLES = 20;
export const GRID_START = 0.3;
export const GRID_END = 3;
export const GRID_STEP = 0.05;

const MIN_STABILITY = 0.1;

/** @param {number} elapsedDays @param {number} stability @param {number} scale */
function predict(elapsedDays, stability, scale) {
  const scaled = Math.max(MIN_STABILITY, stability * scale);
  const value = forgetting_curve(Math.max(0, elapsedDays), scaled);
  return Math.min(0.999, Math.max(0.001, value));
}

/** @param {Array<object>} reviews */
export function fitSamples(reviews) {
  return reviews.filter(
    (log) =>
      Number.isFinite(log.stabilityBefore) &&
      log.stabilityBefore > 0 &&
      Number.isFinite(log.elapsedDaysBefore) &&
      log.elapsedDaysBefore >= 0,
  );
}

/**
 * @param {Array<object>} reviews
 * @param {{gridStep?: number}} [opts]
 */
export function fitStabilityScale(reviews, opts = {}) {
  const samples = fitSamples(reviews);
  if (samples.length < MIN_SAMPLES) {
    fail(ERROR_CODES.VALIDATE, `可拟合样本不足：需要 ≥${MIN_SAMPLES} 条带 stabilityBefore 的复习记录，当前 ${samples.length} 条`);
  }
  const step = opts.gridStep ?? GRID_STEP;
  const grid = [];
  for (let scale = GRID_START; scale <= GRID_END + 1e-9; scale += step) grid.push(Number(scale.toFixed(4)));
  const losses = grid.map((scale) => {
    let loss = 0;
    for (const log of samples) {
      const p = predict(log.elapsedDaysBefore, log.stabilityBefore, scale);
      loss += log.rating >= 3 ? -Math.log(p) : -Math.log(1 - p);
    }
    return { scale, loss: loss / samples.length };
  });
  losses.sort((a, b) => a.loss - b.loss || Math.abs(a.scale - 1) - Math.abs(b.scale - 1));
  return {
    sampleSize: samples.length,
    bestScale: losses[0].scale,
    bestLoss: Number(losses[0].loss.toFixed(4)),
    top: losses.slice(0, 3),
  };
}
