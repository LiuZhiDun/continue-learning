#!/usr/bin/env node
// 评估脚本（M2，只读）：读取状态目录，输出指标 JSON。不联网、不写盘。
// 用法：node scripts/eval.mjs [stateDir]

import os from "node:os";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";
import { coachStatus } from "../src/core/status.mjs";
import { fitStabilityScale } from "../src/core/optimize.mjs";
import { readToolTrace, summarizeToolTrace } from "../src/core/tool-trace.mjs";
import { dayKey, toDate } from "../src/core/time.mjs";

const dir = process.argv[2] ?? path.join(os.homedir(), ".continue-learning");
const store = await openStore(dir, { fsync: false });
const now = new Date();
const cards = store.listCards();
const reviews = store.reviews;

const byProject = {};
for (const card of cards) {
  const key = card.project ?? "default";
  byProject[key] ??= { cards: 0, reviews: 0 };
  byProject[key].cards += 1;
}
for (const log of reviews) {
  const key = log.project ?? "default";
  byProject[key] ??= { cards: 0, reviews: 0 };
  byProject[key].reviews += 1;
}

const firstByCard = new Map();
for (const log of [...reviews].sort((a, b) => toDate(a.reviewedAt) - toDate(b.reviewedAt))) {
  if (!firstByCard.has(log.cardId)) firstByCard.set(log.cardId, log);
}
const firstRatings = [...firstByCard.values()].map((log) => log.rating);
const firstPass = firstRatings.length ? firstRatings.filter((r) => r >= 3).length / firstRatings.length : null;

const byDay = {};
for (const log of reviews) {
  const key = dayKey(toDate(log.reviewedAt), store.config.dayStartHour ?? 4);
  byDay[key] = (byDay[key] ?? 0) + 1;
}

const byMethod = {};
for (const log of reviews) {
  if (!log.method) continue;
  byMethod[log.method] ??= { reviews: 0, passed: 0 };
  byMethod[log.method].reviews += 1;
  if (log.rating >= 3) byMethod[log.method].passed += 1;
}
for (const entry of Object.values(byMethod)) {
  entry.passRate = Number((entry.passed / entry.reviews).toFixed(3));
}

let fit = null;
try {
  fit = fitStabilityScale(reviews);
} catch (error) {
  fit = { skipped: error.message };
}

console.log(
  JSON.stringify(
    {
      stateDir: dir,
      generatedAt: now.toISOString(),
      totals: { cards: cards.length, reviews: reviews.length },
      byProject,
      firstReviewPassRate: firstPass === null ? null : Number(firstPass.toFixed(3)),
      coach: coachStatus(store, { now }),
      byDay,
      byMethod,
      fit,
      toolTrace: summarizeToolTrace(readToolTrace(dir, { limit: 5000 })),
    },
    null,
    2,
  ),
);
