// D14：周报/趋势的事件与去重口径、热图无障碍、教练首答名词、错题多标签命中率，
// 以及缺错因时不隐瞒整段；同时锁定中英词条和会话呈现，不把这些读成完成达标或掌握。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";
import { cardFixture, tempStore } from "./helpers.mjs";
import { coachStatus, errorView, weeklySummary } from "../src/core/status.mjs";
import { buildContextBrief } from "../src/core/context-brief.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
// 以进程本地时区构造日期与事件（UTC 的 CI 与 +08 的桌面端口径一致）。
const local = (month, day, hour, minute = 0, second = 0, ms = 0) =>
  new Date(2026, month - 1, day, hour, minute, second, ms);

const hostHome = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d14-host-"));
const hostGlobal = path.join(hostHome, "global");
fs.mkdirSync(hostGlobal);
process.env.CONTINUE_LEARNING_GLOBAL_DIR = hostGlobal;
fs.writeFileSync(path.join(hostGlobal, "global.json"), JSON.stringify({ workspaces: { demo: { enabled: true } } }));
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { apply } = await import("../src/hosts/dsh/index.mjs");
const tools = new Map();
apply({
  effect(fn) { fn(); return () => {}; },
  inject(deps, fn) {
    if (deps.includes("tools")) fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
    if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register() { return () => {}; } } } });
    return () => {};
  },
  logger: { info() {}, warn() {}, error() {} },
}, {});
const render = (name, args, value) => tools.get(name).output.render(args, value).map((part) => part.text).join("\n");

function addCard(store, overrides) {
  const card = cardFixture({ project: "p1", createdAt: overrides.createdAt ?? new Date().toISOString(), ...overrides });
  store.appendCardEvent(card, "card_created");
}

test("D14 core：周报分开展示回忆事件、去重卡、新卡与已收尾轮次；主动结束不写成达标", async () => {
  const { store } = await tempStore();
  const now = local(12, 23, 10);
  addCard(store, { id: "d14-c1", tags: ["a", "b"], createdAt: new Date(now.getTime() - 86400000).toISOString() });
  const append = (id, rating, at, extra = {}) => store.appendReview({
    id, cardId: "d14-c1", project: "p1", reviewedAt: new Date(at).toISOString(), rating,
    reviewKind: extra.reviewKind ?? "review", ...(extra.errorType ? { errorType: extra.errorType } : {}),
  });
  // 同一张卡同日先学后复习：两个互斥事件组各自去重，事件次数与卡数不能互读。
  append("d14-r1", 2, local(12, 23, 9), { reviewKind: "learn" });
  append("d14-r2", 4, local(12, 23, 9, 10));
  append("d14-r3", 1, local(12, 23, 9, 20), { errorType: "concept" });
  store.appendSession({ id: "d14-done", project: "p1", state: "completed", finishedAt: new Date(now.getTime() - 7200000).toISOString() });
  store.appendSession({ id: "d14-abandoned", project: "p1", state: "abandoned", finishedAt: new Date(now.getTime() - 3600000).toISOString() });
  store.appendSession({ id: "d14-active", project: "p1", state: "active", startedAt: now.toISOString(), finishedAt: null });
  store.appendSession({ id: "d14-old", project: "p1", state: "completed", finishedAt: new Date(now.getTime() - 8 * 86400000).toISOString() });

  const weekly = weeklySummary(store, { project: "p1", now });
  assert.equal(weekly.totals.learnedReviews, 1);
  assert.equal(weekly.totals.learnedCards, 1);
  assert.equal(weekly.totals.reviews, 2);
  assert.equal(weekly.totals.cards, 1);
  assert.equal(weekly.totals.allCards, 1, "同卡跨学习/复习仍只有 1 张去重卡");
  assert.equal(weekly.totals.weakReviews, 2);
  assert.equal(weekly.totals.newCards, 1);
  assert.equal(weekly.totals.sessions, 2, "已收尾含主动结束；不含进行中或窗口外");
  assert.deepEqual(weekly.days.find((day) => day.date === "2026-12-23"), {
    date: "2026-12-23", reviewed: 1, learned: 1, reviewedOnly: 1, again: 1,
  });
  assert.deepEqual(weekly.weakTags, [{ tag: "a", count: 2 }, { tag: "b", count: 2 }]);
  assert.match(weekly.recommendations[0], /这周你常回看「a」；想的话，下周也可以再翻翻这些内容。/);

  const text = render("cl_weekly", { project: "p1" }, weekly);
  assert.match(text, /新学 \*\*1\*\* 次（1 张卡）· 回看 \*\*2\*\* 次（1 张卡）· 新收下 \*\*1\*\* 张 · 当时没想起来 2 次/);
  assert.match(text, /收尾的轮次 \*\*2\*\*（包括主动先到这里）/);
  assert.match(text, /收尾轮次只表示那轮聊天结束了，和想起多少无关/);
  assert.match(text, /不能相加当总数/);
});

test("D14 core + host：多标签命中率各按全部低分事件作分母、合计可>100%，缺 errorType 仍保留标签/趋势/下一步", async () => {
  const { store } = await tempStore();
  const now = local(12, 23, 10);
  addCard(store, { id: "d14-c1", front: "多标签卡", tags: ["a", "b"], createdAt: new Date(now.getTime() - 86400000).toISOString() });
  const append = (id, rating, at, extra = {}) => store.appendReview({
    id, cardId: "d14-c1", project: "p1", reviewedAt: at, rating, reviewKind: "review",
    ...(extra.errorType ? { errorType: extra.errorType } : {}),
  });
  append("d14-r1", 2, local(12, 23, 9)); // 故意不标 errorType
  append("d14-r3", 1, local(12, 23, 9, 20), { errorType: "concept" });

  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10, now });
  assert.equal(view.total, 2);
  assert.deepEqual(view.byType, { concept: 1 });
  assert.deepEqual(view.byTypeShare, { concept: 0.5 }, "缺错因不推断：已标错因占比分母仍是低分事件总数");
  assert.deepEqual(view.byTag, { a: 2, b: 2 });
  assert.deepEqual(view.byTagShare, { a: 1, b: 1 });
  assert.ok(Object.values(view.byTagShare).reduce((sum, value) => sum + value, 0) > 1, "多标签各自命中，合计可超过 1");
  assert.equal(view.suggestions.length, 1);
  assert.ok(Array.isArray(view.recent) && view.recent.length === 2);
  assert.ok(Object.values(view.byTagShare).every((value) => value <= 1), "每个标签自身仍是命中率，不是构成比");

  const text = render("cl_errors", { project: "p1" }, view);
  assert.match(text, /最近想再听一遍的内容（30 天，共 2 条回忆记录）/);
  assert.match(text, /「哪里没想起来」小提示（byTypeShare；分母 2 条回忆记录.*concept 50%。没有留小提示的记录不猜测原因/);
  assert.match(text, /标签命中率（byTagShare；分母 2 条回忆记录）：a 100% \/ b 100%。.*合计可超过 100%；这是命中率，不是构成比。/);
  assert.match(text, /近来节奏（trend，按回忆记录条数计，不按去重卡数）：近 7 天 2 条/);
  assert.match(text, /下一步：可以先看看反复让你想再听一遍的卡/);
});

test("D14 core + host：低分事件全部缺 errorType 时管理视图不隐藏标签/趋势/建议，也不声称没有卡住", async () => {
  const { store } = await tempStore();
  const now = local(12, 23, 10);
  addCard(store, { id: "d14-mis", front: "只记得边界", tags: ["边界"], createdAt: new Date(now.getTime() - 86400000).toISOString() });
  store.appendReview({ id: "d14-r1", cardId: "d14-mis", project: "p1", reviewedAt: local(12, 23, 9).toISOString(), rating: 2, reviewKind: "review" });
  store.appendReview({ id: "d14-r2", cardId: "d14-mis", project: "p1", reviewedAt: local(12, 23, 9, 10).toISOString(), rating: 2, reviewKind: "review" });
  const view = errorView(store, { project: "p1", windowDays: 30, limit: 10, now });
  assert.equal(view.total, 2);
  assert.deepEqual(view.byType, {});
  assert.deepEqual(view.byTypeShare, {});
  assert.deepEqual(view.byTag, { 边界: 2 });
  assert.deepEqual(view.byTagShare, { 边界: 1 });
  assert.ok(view.trend.last7 >= 1 && view.nextStep);

  const text = render("cl_errors", { project: "p1" }, view);
  assert.match(text, /最近想再听一遍的内容（30 天，共 2 条回忆记录）/);
  assert.match(text, /小提示（byTypeShare）：这些记录都没有留小提示，不猜测原因/);
  assert.match(text, /标签命中率（byTagShare；分母 2 条回忆记录）：边界 100%/);
  assert.match(text, /近来节奏（trend，按回忆记录条数计，不按去重卡数）/);
  assert.match(text, /下一步：/);
  assert.doesNotMatch(text, /最近没有卡住的记录/, "仍有想再确认的记录，只是缺小提示");
});

test("D14 host：coach_status 把历史首答达标与启发式复习状态明确称为非掌握", async () => {
  const { store } = await tempStore();
  const now = local(12, 23, 10);
  addCard(store, { id: "d14-first-a", state: "review", lapses: 0, createdAt: new Date(now.getTime() - 86400000).toISOString() });
  addCard(store, { id: "d14-first-b", state: "review", lapses: 1, createdAt: new Date(now.getTime() - 86400000).toISOString() });
  store.appendReview({ id: "d14-a1", cardId: "d14-first-a", project: "p1", reviewedAt: local(12, 22, 9).toISOString(), rating: 4, reviewKind: "review" });
  store.appendReview({ id: "d14-a2", cardId: "d14-first-a", project: "p1", reviewedAt: local(12, 23, 9).toISOString(), rating: 4, reviewKind: "review" });
  store.appendReview({ id: "d14-b1", cardId: "d14-first-b", project: "p1", reviewedAt: local(12, 22, 9).toISOString(), rating: 1, reviewKind: "review" });
  store.appendReview({ id: "d14-b2", cardId: "d14-first-b", project: "p1", reviewedAt: local(12, 23, 9).toISOString(), rating: 4, reviewKind: "review" });
  const value = coachStatus(store, { now, windowDays: 30, project: "p1" });
  assert.equal(value.firstReviewPassRate, 0.5, "只看每卡历史第一次复习，后续答对不改写历史首答");
  assert.deepEqual(value.mastery, { unstable: 0, growing: 1, stable: 1 });
  const text = render("cl_coach_status", { windowDays: 30 }, value);
  assert.match(text, /第一次回看时想起来的比例：50%。.*第一次回看的卡里，当时自报「想起来了」或「很顺畅」的占多少。.*不是对你的能力判断/);
  assert.match(text, /卡片现在的回看节奏：想再熟悉一下 0 张 \/ 慢慢熟起来 1 \/ 最近比较顺手 1。.*不代表能力高低，也不是对你的评价/);
  assert.match(text, /这些只是帮你决定下一轮想回看什么的小参考，不是对你的评价/);
  assert.doesNotMatch(text, /得分|正确率/);
});

test("D14 panel：趋势/热图与错题双语断言（事件、去重、命中率、缺错因不隐藏整段）", () => {
  const client = fs.readFileSync(path.join(root, "client.js"), "utf8");
  const trendsStart = client.indexOf("function ScreenTrends(");
  const trends = client.slice(trendsStart, client.indexOf("function ScreenAppearance(", trendsStart));
  const errorsStart = client.indexOf("function ScreenErrors(");
  const errors = client.slice(errorsStart, trendsStart);
  for (const key of [
    "近 7 天学习（次）", "近 7 天复习（次）", "近 7 天新增（张）", "近 7 天涉及卡片（张）",
    "学习 {0} 次 · 复习 {1} 次 · 新卡 {2} 张",
    "最近 28 天 · 回忆记录次数：颜色越深，当天回忆记录越多", "{0} · 回忆记录 {1} 次",
    "本周（含今天）涉及 {0} 张去重卡 · 已收尾轮次 {1} 轮（含主动结束）",
    "这些想再确认的记录都没有标注回忆线索，按未知处理、不推断；标签、趋势和建议仍照常统计。",
    "标签命中率：以 {0} 条想再确认的记录为分母；同一张卡的多个标签各命中一次，合计可超过 100%，不是构成比。",
    "这些想再确认的记录对应的卡片没有标签。", "回忆线索与标签", "最近 7 天", "前 7 天", "涉及卡片",
  ]) assert.ok(client.includes(`"${key}":`), `双语词典缺少 D14 新词条：${key}`);
  assert.match(trends, /t\("学习 \{0\} 次 · 复习 \{1\} 次 · 新卡 \{2\} 张"/);
  assert.match(trends, /回忆记录 \{1\} 次[\s\S]*"aria-label"/, "热图单元的 aria-label 用回忆记录次数");
  assert.match(trends, /"aria-label": t\("\{0\} · 回忆记录 \{1\} 次", \[day\.date, day\.count\]\)/);
  assert.match(trends, /role: "status", "aria-live": "polite"/);
  assert.match(trends, /已收尾轮次 \{1\} 轮（含主动结束）/);
  assert.match(trends, /这周有 \{0\} 次想再确认的回忆，但这些卡没有打标签/);
  assert.match(errors, /total > 0\s*\? t\("这些想再确认的记录都没有标注回忆线索，按未知处理、不推断；标签、趋势和建议仍照常统计。"\)\s*: t\("继续按自己的节奏走就好；记录会慢慢积累起来。"\)/, "零条才说按自己的节奏；有想再确认但缺线索时保留其他信号");
  assert.match(errors, /合计可超过 100%，不是构成比/);
  assert.match(errors, /t\("下一步：\{0\}", \[t\(errors\.nextStep\)\]\)/);
});

test("D14：阶段/上下文不再把近 14 天去重卡写成「本周已过」", async () => {
  const { store } = await tempStore();
  const now = local(12, 23, 10);
  addCard(store, { id: "d14-context", state: "review", createdAt: new Date(now.getTime() - 86400000).toISOString() });
  for (let i = 0; i < 3; i += 1) {
    store.appendReview({ id: `d14-ctx-${i}`, cardId: "d14-context", project: "p1", reviewedAt: local(12, 23, 9, i).toISOString(), rating: 4, reviewKind: "review" });
  }
  const brief = buildContextBrief(store, { project: "p1", now });
  assert.match(brief.text, /近 14 天回忆过 1 张（3 次）/);
  assert.doesNotMatch(brief.text, /本周已过/);
});
