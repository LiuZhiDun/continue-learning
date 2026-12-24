// D12：同屏“含今天近 7 个逻辑日”与目标周进度同源；今天首柱区分现在到期/今天稍后到期/逾期。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { cardFixture, tempStore } from "./helpers.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { goalStatus, weeklySummary } from "../src/core/status.mjs";
import { buildToday, forecastDue } from "../src/core/today.mjs";

function addReview(store, at, id, options = {}) {
  store.appendReview({
    id: `d12-${id}`,
    cardId: options.cardId ?? `d12-card-${id}`,
    reviewedAt: new Date(at).toISOString(),
    rating: options.rating ?? 4,
    project: options.project === undefined ? "p1" : options.project,
    reviewKind: options.reviewKind ?? "review",
  });
}

function addGoal(store, project, patch = {}) {
  setConfigValue(store, {
    key: "goals",
    value: {
      title: "口径演示",
      outcome: "同屏口径一致",
      target: "2027-01-31",
      weeklyMinutes: 300,
      graceDays: 1,
      scope: project,
      ...patch,
    },
  });
}

function addDueCard(store, { id, due, project = "p1", state = "review" }) {
  const iso = new Date(due).toISOString();
  store.appendCardEvent(cardFixture({ id, project, front: id, back: id, state, due: iso, createdAt: iso, updatedAt: iso }), "card_created");
}

test("D12 core：dayStartHour=8 时目标周进度与 weeklySummary 共用含今天 7 个逻辑日窗口，旧标签也计入", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "dayStartHour", value: 8 });
  addGoal(store, "p1");
  const now = new Date("2026-12-23T10:00:00+08:00");

  addReview(store, "2026-12-17T07:59:59.999+08:00", "before-window");
  addReview(store, "2026-12-17T08:00:00.000+08:00", "at-start", { reviewKind: "learn", cardId: "learn-1" });
  addReview(store, "2026-12-23T09:00:00.000+08:00", "before-now", { cardId: "review-1" });
  addReview(store, "2026-12-23T10:00:00.000+08:00", "at-now", { cardId: "review-2" });
  addReview(store, "2026-12-23T10:00:00.001+08:00", "one-ms-future");
  addReview(store, "2026-12-17T09:00:00.000+08:00", "other-project", { project: "p2" });

  const weekly = weeklySummary(store, { now, project: "p1" });
  const weeklyAll = weeklySummary(store, { now });
  assert.deepEqual(weekly, weeklyAll, "旧 project 标签只是来源标记：显式 p1 与全量周报同源");
  assert.equal(weekly.dayStartHour, 8);
  assert.equal(weekly.since, "2026-12-17T08:00:00+08:00");
  assert.deepEqual(weekly.days.map((d) => d.date), [
    "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23",
  ]);
  assert.equal(weekly.totals.learnedCards, 1);
  assert.equal(weekly.totals.learnedReviews, 1);
  assert.equal(weekly.totals.cards, 3, "旧标签 p2 的复习也计入去重卡数");
  assert.equal(weekly.totals.reviews, 3);
  assert.equal(weekly.totals.allCards, 4);
  assert.deepEqual(weekly.days.find((d) => d.date === "2026-12-17"), {
    date: "2026-12-17", reviewed: 2, learned: 1, reviewedOnly: 1, again: 0,
  }, "首日：新学卡与旧标签的复习卡分项计入，reviewed 不重复计同一张");

  const goal = goalStatus(store, { now, project: "p1" });
  // D31：旧 project 标签只是工作区内的来源标记，目标进度不再被它切分。
  assert.equal(goal.doneThisWeek, 4);
  assert.equal(goal.doneWeekReviews, 4);
  assert.equal(goal.week.since, weeklyAll.since);
  assert.equal(goal.week.dayStartHour, weeklyAll.dayStartHour);
  assert.equal(goal.week.since, weekly.since);
  assert.equal(goal.week.dayStartHour, 8);
  assert.deepEqual(goal.week.days, weeklyAll.days, "工作区目标逐日进度不随旧标签筛选缩水");
  for (const key of ["learnedCards", "learnedReviews", "cards", "reviews", "allCards", "weakReviews"]) {
    assert.equal(goal.week.totals[key], weeklyAll.totals[key], `工作区目标周进度与全量周报 ${key} 同源`);
  }

  const today = buildToday(store, { now, project: "p1" });
  assert.deepEqual(today.goal.week, goal.week, "今日目标与目标回执带同一周进度");
  assert.equal(today.goal.doneThisWeek, goal.doneThisWeek);
  assert.equal(today.goal.doneWeekReviews, goal.doneWeekReviews);
});

test("D12 core：dayStartHour=6 的凌晨跨日逻辑周，含起点与 now、排除未来", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "dayStartHour", value: 6 });
  addGoal(store, null);
  const now = new Date("2026-12-23T02:00:00+08:00");

  addReview(store, "2026-12-16T05:59:59.999+08:00", "before", { project: null });
  addReview(store, "2026-12-16T06:00:00.000+08:00", "at-start", { project: null, reviewKind: "learn" });
  addReview(store, "2026-12-23T01:59:59.999+08:00", "late-night", { project: null });
  addReview(store, "2026-12-23T02:00:00.000+08:00", "at-now", { project: null });
  addReview(store, "2026-12-23T02:00:00.001+08:00", "future", { project: null });
  addReview(store, "2026-12-23T06:00:00.000+08:00", "future-logical-day", { project: null });

  const weekly = weeklySummary(store, { now, project: null });
  assert.equal(weekly.since, "2026-12-16T06:00:00+08:00");
  assert.deepEqual(weekly.days.map((d) => d.date), [
    "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22",
  ]);
  assert.equal(weekly.totals.allCards, 3);
  assert.equal(weekly.totals.learnedReviews, 1);
  assert.equal(weekly.totals.reviews, 2);

  const goal = goalStatus(store, { now, project: null });
  assert.equal(goal.doneThisWeek, 3);
  assert.equal(goal.doneWeekReviews, 3);
  assert.equal(goal.week.since, weekly.since);
  assert.deepEqual(goal.week.days, weekly.days);
  assert.deepEqual(buildToday(store, { now, project: null }).goal.week, goal.week);
});

test("D12 core：forecastDue 首柱区分逾期、今天已到期、今天稍后到期，旧标签计入并与 today.due 同源", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-10T10:00:00+08:00");
  addDueCard(store, { id: "overdue", due: "2026-12-10T03:00:00+08:00" });
  addDueCard(store, { id: "start-of-day", due: "2026-12-10T04:00:00+08:00" });
  addDueCard(store, { id: "at-now", due: "2026-12-10T10:00:00+08:00" });
  addDueCard(store, { id: "later", due: "2026-12-10T10:00:00.001+08:00" });
  addDueCard(store, { id: "later-last-ms", due: "2026-12-11T03:59:59.999+08:00" });
  addDueCard(store, { id: "tomorrow", due: "2026-12-11T04:00:00+08:00" });
  addDueCard(store, { id: "other-project", due: "2026-12-10T03:00:00+08:00", project: "p2" });
  addDueCard(store, { id: "new-card", due: "2026-12-10T03:00:00+08:00", state: "new" });

  const forecast = forecastDue(store, { now, project: "p1", dayStartHour: 4 });
  assert.equal(forecast.length, 7);
  assert.equal(forecast[0].day, "2026-12-10");
  assert.equal(forecast[0].count, 6, "旧标签 p2 的逾期卡也计入首柱，new 卡仍排除");
  assert.equal(forecast[0].overdue, 2);
  assert.equal(forecast[0].dueNow, 4);
  assert.equal(forecast[0].dueToday, 2);
  assert.equal(forecast[0].laterToday, 2);
  assert.equal(forecast[0].count, forecast[0].dueNow + forecast[0].laterToday);
  assert.equal(forecast[0].dueNow, forecast[0].overdue + forecast[0].dueToday);
  assert.deepEqual(forecast[1], { day: "2026-12-11", count: 1 }, "后续日期桶保持原结构，不污染首柱字段");
  assert.deepEqual(forecast.slice(2), [
    { day: "2026-12-12", count: 0 },
    { day: "2026-12-13", count: 0 },
    { day: "2026-12-14", count: 0 },
    { day: "2026-12-15", count: 0 },
    { day: "2026-12-16", count: 0 },
  ]);

  const today = buildToday(store, { now, project: "p1" });
  assert.deepEqual(today.forecast, forecast);
  assert.equal(today.due.total, 4);
  assert.equal(today.due.total, forecast[0].dueNow);
  assert.equal(today.due.overdue, 2);
  assert.equal(today.due.overdue, forecast[0].overdue);
});

test("D12 宿主：/state 的 future7 首柱透出分项且与 queue/todayPlan 同源，旧标签不隐藏", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d12-host-"));
  const globalDir = path.join(root, "global");
  fs.mkdirSync(globalDir);
  const wcwd = path.join(root, "workspace-x");
  const stateDir = path.join(wcwd, ".continue-learning");
  fs.mkdirSync(stateDir, { recursive: true });
  delete process.env.CONTINUE_LEARNING_STATE_DIR;
  process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
  fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [wcwd]: { enabled: true } } }));
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "@deepseek-ai/dsh-tools") {
        return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
  const { openStore } = await import("../src/core/store.mjs");
  const { apply } = await import("../src/hosts/dsh/index.mjs");
  const tools = new Map();
  const routes = new Map();
  apply({
    effect(fn) { fn(); return () => {}; },
    inject(deps, fn) {
      if (deps.includes("tools")) fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
      if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register(definition) { routes.set(definition.path, definition.fetch); return () => {}; } } } });
      return () => {};
    },
    logger: { info() {}, warn() {}, error() {} },
  }, {});

  const store = await openStore(stateDir, { fsync: false });
  const now = new Date();
  addDueCard(store, { id: "due-now", project: "workspace-x", due: new Date(now.getTime() - 3600000).toISOString() });
  addDueCard(store, { id: "due-later", project: "legacy-tag", due: new Date(now.getTime() + 3600000).toISOString() });
  addReview(store, new Date(now.getTime() - 60000), "host", { project: "legacy-tag" });
  addGoal(store, "workspace-x");

  const route = routes.get("/api/continue-learning/state");
  assert.ok(route, "宿主应注册 /state 路由");
  const response = await route({ json: async () => ({ cwd: wcwd, project: "workspace-x", sessionId: "d12-host-session" }) });
  const payload = await response.json();
  assert.ok(payload.value, `宿主 /state 应返回状态：${JSON.stringify(payload)}`);
  const state = payload.value;

  const first = state.future7[0];
  for (const key of ["count", "overdue", "dueNow", "dueToday", "laterToday"]) assert.equal(typeof first[key], "number", `future7[0].${key} 应为数值`);
  assert.equal(first.count, 2, "旧标签 due-later 与当前 card 一起进入首柱计数");
  assert.equal(first.dueNow, 1);
  assert.equal(first.laterToday, 1, "旧标签的今天稍后到期仍归当天稍后");
  assert.equal(first.count, first.dueNow + first.laterToday);
  assert.equal(first.dueNow, first.overdue + first.dueToday);
  assert.equal(first.dueNow, state.queue.due.total, "future7 首柱 dueNow 对齐顶部当前待复习");
  assert.equal(first.dueNow, state.todayPlan.due.total);
  assert.equal(first.overdue, state.queue.due.overdue);
  for (const key of ["count"]) assert.equal(first[key], state.todayPlan.forecast[0][key]);
  assert.equal(state.future7[1].overdue, undefined, "后续日期桶不携带首柱分项");
  assert.equal(typeof state.goal.week, "object", "/state 目标应包含同源周进度");
  assert.equal(state.goal.week.since, state.weekly.since);
  assert.equal(state.goal.week.dayStartHour, state.weekly.dayStartHour);
  assert.deepEqual(state.goal.week.days, state.weekly.days);
  assert.equal(state.goal.week.totals.allCards, state.weekly.totals.allCards);
  assert.equal(state.weekly.totals.allCards, 1, "旧标签的今日复习仍计入周活动");
});
