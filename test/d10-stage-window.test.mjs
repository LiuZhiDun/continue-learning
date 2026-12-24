import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildStageReview } from "../src/core/stage.mjs";
import { buildContextBrief } from "../src/core/context-brief.mjs";
import { tempStore } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

function addReview(store, at, id, rating = 4, project = null) {
  store.appendReview({
    id: `d10-${id}`,
    cardId: `d10-card-${id}`,
    reviewedAt: new Date(at).toISOString(),
    rating,
    project,
    reviewKind: "review",
  });
}

test("D10：阶段回顾读取配置的 dayStartHour（非默认8点），窗口为含今天的14个逻辑日桶，旧标签照常计入", async () => {
  const { store } = await tempStore();
  store.config = { ...store.config, dayStartHour: 8 };
  const now = new Date("2026-12-23T06:00:00+08:00");
  // 逻辑今天=12-22，14桶从12-09 08:00起；旧默认4点的14天前缀从12-09 04:00起，会多算05:00那条。
  addReview(store, "2026-12-09T05:00:00+08:00", "too-early");
  addReview(store, "2026-12-09T09:00:00+08:00", "first-bucket", 4, "p2");
  const review = buildStageReview(store, { project: "p1", now });
  assert.equal(review.windowDays, 14);
  assert.equal(review.reviewed, 1, "旧 project 标签 p2 的记录也计入工作区窗口");
  assert.equal(review.reviewedEvents, 1);
  assert.equal(review.passed, 1);
});

test("D10：14个逻辑日桶含今天，边界含起点与 now，排除 future 与第15桶", async () => {
  const { store } = await tempStore();
  store.config = { ...store.config, dayStartHour: 8 };
  const now = new Date("2026-12-23T06:00:00+08:00");
  addReview(store, "2026-12-09T07:59:59.999+08:00", "before-cutoff");
  addReview(store, "2026-12-09T08:00:00.000+08:00", "at-cutoff");
  addReview(store, "2026-12-22T07:59:59.999+08:00", "last-moment-previous-logical-day");
  addReview(store, "2026-12-23T05:59:59.999+08:00", "today-before-now");
  addReview(store, "2026-12-23T06:00:00.000+08:00", "at-now");
  addReview(store, "2026-12-23T06:00:00.001+08:00", "one-ms-future");
  addReview(store, "2026-12-23T09:00:00.000+08:00", "future-logical-day");
  addReview(store, "2026-12-30T12:00:00+08:00", "far-future");
  const review = buildStageReview(store, { project: null, now });
  assert.equal(review.reviewed, 4);
  assert.equal(review.reviewedEvents, 4);
  assert.equal(review.passed, 4);
});

test("D10：dayStartHour=6 跨日逻辑日窗口（now 在凌晨归属昨天逻辑日），计入旧标签并排除未来", async () => {
  const { store } = await tempStore();
  store.config = { ...store.config, dayStartHour: 6 };
  const now = new Date("2026-12-10T02:00:00+08:00");
  // 逻辑今天=12-09；14桶为11-26..12-09，均从各自06:00起。
  addReview(store, "2026-11-26T05:59:59.999+08:00", "before-cutoff");
  addReview(store, "2026-11-26T06:00:00.000+08:00", "at-cutoff");
  addReview(store, "2026-12-08T05:59:59.999+08:00", "pre-midnight-logical");
  addReview(store, "2026-12-10T02:00:00.000+08:00", "at-now", 4, "p2");
  addReview(store, "2026-12-10T02:00:00.001+08:00", "one-ms-future");
  addReview(store, "2026-12-10T06:00:00.000+08:00", "future-logical-day");
  const review = buildStageReview(store, { project: "p1", now });
  assert.equal(review.reviewed, 3);
  assert.equal(review.reviewedEvents, 3);
  assert.equal(review.passed, 3);
  const brief = buildContextBrief(store, { project: "p1", now });
  assert.match(brief.text, /近 14 天回忆过 3 张（3 次）/);
});

test("D10：阶段回顾的所有调用方显式传配置 dayStartHour", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  const calls = [...host.matchAll(/buildStageReview\(store, \{([^}]*)\}\)/g)].map((match) => match[1]);
  assert.equal(calls.length, 2, "host 应只有工具与面板两个阶段回顾调用点");
  for (const args of calls) assert.match(args, /dayStartHour: store\.config\.dayStartHour \?\? 4/);
  const brief = fs.readFileSync(path.join(here, "..", "src", "core", "context-brief.mjs"), "utf8");
  assert.match(brief, /buildStageReview\(store, \{ project, now, dayStartHour: store\.config\.dayStartHour \?\? 4 \}\)/);
});
