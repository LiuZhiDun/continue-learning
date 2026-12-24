// D06：今天屏/todayPlan/queue 统一为整个工作区口径（含笔记/连续天数/末次复习）；旧项目标签与空串不再切分范围。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { WORKSPACE_PROJECT_KEY } from "../src/contracts.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";
import { buildToday } from "../src/core/today.mjs";
import { reviewStatus, reviewInProject, buildQueue } from "../src/core/queue.mjs";

test("D06 core：今日屏/队列/连续天数/笔记统一覆盖整个工作区，旧标签与无标签都不隐藏", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-24T12:00:00+08:00");
  store.now = () => now; // 笔记时间戳也固定在同一个本地逻辑日，避免跨时区/跨午夜漂移
  const today = now.toISOString();
  for (const [project, id] of [["p1", "c-p1"], ["p2", "c-p2"], [null, "c-gen"]]) {
    store.appendCardEvent(cardFixture({ id, project, state: "review", due: new Date(now.getTime() - 3600000).toISOString(), createdAt: today, updatedAt: today }), "card_created");
  }
  for (const [project, id] of [["p1", "r-p1"], ["p2", "r-p2"], [null, "r-gen"]]) {
    store.appendReview({ id, cardId: `c-${project === null ? "gen" : project}`, project, reviewedAt: today, rating: 3 });
  }
  store.appendNote("[project:p1] p1 笔记");
  store.appendNote("[project:p2] p2 笔记");
  store.appendNote("通用区无标签笔记");
  for (const [project, label] of [["p1", "p1"], ["p2", "p2"], [null, "通用区"]]) {
    const t = buildToday(store, { now, project });
    assert.equal(t.reviewedToday, 3, `${label} 今日次数覆盖全工作区旧来源`);
    assert.equal(t.reviewedCardsToday, 3, `${label} 去重卡覆盖全工作区旧来源`);
    assert.equal(t.due.total, 3, `${label} 待复习覆盖全工作区旧来源`);
    assert.equal(t.streak.current, 1, `${label} 连续天数只算自己`);
    assert.equal(t.createdToday, 3, `${label} 今日新收卡覆盖全工作区`);
    assert.equal(t.notesToday, 3, `${label} 今日笔记含旧标签与无标签历史记录`);
    assert.equal(t.project, WORKSPACE_PROJECT_KEY);
    assert.equal(buildQueue(store, { now, project }).due.total, 3, `${label} 队列覆盖全工作区`);
    assert.equal(reviewStatus(store, { now, project }).todayDone, 3, `${label} 队列摘要覆盖全工作区`);
  }
  assert.equal(reviewInProject({ project: null }, "default"), true, "单工作区中任何旧标签都是同一范围");
  assert.equal(reviewInProject({ project: "default" }, null), true, "核心反向同样不隔离");
});

test("D06 宿主：/state 的 today/todayPlan/history/future7 与 cl_today/cl_review_queue 同范围", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d06-scope-"));
  const globalDir = path.join(root, "global");
  fs.mkdirSync(globalDir);
  const wcwd = path.join(root, "workspace-x");
  const stateDir = path.join(wcwd, ".continue-learning");
  fs.mkdirSync(stateDir, { recursive: true });
  delete process.env.CONTINUE_LEARNING_STATE_DIR;
  process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
  fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [wcwd]: { enabled: true } } }));
  registerHooks({ resolve(specifier, context, nextResolve) { if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true }; return nextResolve(specifier, context); } });
  const { openStore } = await import("../src/core/store.mjs");
  const { apply } = await import("../src/hosts/dsh/index.mjs");
  const tools = new Map();
  const routes = new Map();
  apply({ effect(fn) { fn(); return () => {}; }, inject(deps, fn) { if (deps.includes("tools")) fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } }); if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register(definition) { routes.set(definition.path, definition.fetch); return () => {}; } } } }); return () => {}; }, logger: { info() {}, warn() {}, error() {} } }, {});
  const store = await openStore(stateDir, { fsync: false });
  const now = new Date();
  const due = new Date(now.getTime() - 3600000).toISOString();
  const reviewTimes = { wx: new Date(now.getTime() - 240000).toISOString(), p1: new Date(now.getTime() - 60000).toISOString(), p2: new Date(now.getTime() - 120000).toISOString(), gen: new Date(now.getTime() - 180000).toISOString() };
  const projects = [["workspace-x", "wx"], ["p1", "p1"], ["p2", "p2"], [null, "gen"]];
  for (const [project, tag] of projects) {
    store.appendCardEvent(cardFixture({ id: `c-${tag}`, project, front: `card-${tag}`, back: `back-${tag}`, state: "review", due, createdAt: due, updatedAt: due }), "card_created");
    store.appendReview({ id: `r-${tag}`, cardId: `c-${tag}`, project, reviewedAt: reviewTimes[tag], rating: 3 });
  }
  store.appendNote("[project:workspace-x] wx 今日笔记");
  store.appendNote("[project:p1] p1 今日笔记");
  store.appendNote("通用区今日笔记");
  const route = routes.get("/api/continue-learning/state");
  const call = (name, args, cwd = wcwd, sessionId = "d06-session") => tools.get(name).execute(args, { agent: { session: { id: sessionId, header: { cwd } } } });
  const state = async (project, sessionId = "d06-session") => (await (await route({ json: async () => ({ cwd: wcwd, ...(project === undefined ? {} : { project }), sessionId }) })).json()).value;
  const allCards = ["c-wx", "c-p1", "c-p2", "c-gen"];
  const inputs = [
    ["default", "default 输入是当前工作区别名"],
    [undefined, "省略跟随当前工作区"],
    ["p1", "旧项目标签不再切分范围"],
    ["", "旧空串不再切出通用区"],
    [null, "null 不再切出通用区"],
  ];
  for (const [input, label] of inputs) {
    const s = await state(input, "d06-session");
    assert.equal(s.project, "workspace-x", `${label}: /state project 只展示工作区名`);
    assert.equal(s.today.reviews, 4, `${label}: /state 今日次数覆盖全工作区`);
    assert.equal(s.today.cardCount, 4, `${label}: /state 今日去重卡覆盖全工作区`);
    assert.deepEqual(new Set(s.today.cards.map((row) => row.cardId)), new Set(allCards), `${label}: /state 今日卡列表含全工作区历史来源`);
    assert.equal(s.todayPlan.reviewedToday, 4, `${label}: todayPlan 今日次数与 state 一致`);
    assert.equal(s.todayPlan.reviewedCardsToday, 4, `${label}: todayPlan 去重卡与 state 一致`);
    assert.equal(s.todayPlan.due.total, 4, `${label}: todayPlan 待复习覆盖全工作区`);
    assert.equal(s.todayPlan.streak.current, 1, `${label}: todayPlan 连续天数按全工作区算`);
    assert.equal(s.todayPlan.createdToday, 4, `${label}: todayPlan 今日收卡覆盖全工作区`);
    assert.equal(s.todayPlan.notesToday, 3, `${label}: todayPlan 今日笔记含旧标签与无标签记录`);
    assert.equal(s.queue.due.total, 4, `${label}: state.queue 待复习覆盖全工作区`);
    assert.deepEqual(new Set(s.queue.cards.map((row) => row.cardId)), new Set(allCards), `${label}: state.queue 列表含全工作区卡片`);
    assert.equal(s.history.at(-1).count, 4, `${label}: 近28天今日覆盖全工作区`);
    assert.equal(s.future7.reduce((sum, row) => sum + row.count, 0), 4, `${label}: future7 未来覆盖全工作区`);
    assert.equal(s.future7[0].count, 4, `${label}: future7 首个逻辑日覆盖全工作区逾期`);
    const args = input === undefined ? {} : { project: input };
    const today = await call("cl_today", args, wcwd, "d06-session");
    assert.equal(today.project, "workspace-x", `${label}: cl_today project 为工作区名`);
    assert.equal(today.reviewedToday, 4, `${label}: cl_today 今日次数覆盖全工作区`);
    assert.equal(today.reviewedCardsToday, 4, `${label}: cl_today 去重卡覆盖全工作区`);
    assert.equal(today.due.total, 4, `${label}: cl_today 待复习覆盖全工作区`);
    assert.equal(today.streak.current, 1, `${label}: cl_today 连续天数按全工作区算`);
    assert.equal(today.createdToday, 4, `${label}: cl_today 今日收卡覆盖全工作区`);
    assert.equal(today.notesToday, 3, `${label}: cl_today 今日笔记含旧标签与无标签记录`);
    const q = await call("cl_review_queue", args, wcwd, "d06-session");
    assert.equal(q.todayDone, 4, `${label}: cl_review_queue 今日次数覆盖全工作区`);
    assert.equal(q.reviewedCardsToday, 4, `${label}: cl_review_queue 去重卡覆盖全工作区`);
    assert.equal(q.due.total, 4, `${label}: cl_review_queue 待复习覆盖全工作区`);
    assert.equal(q.streak.days, 1, `${label}: cl_review_queue 连续天数按全工作区算`);
    assert.equal(Date.parse(q.lastReviewedAt), Date.parse(store.reviews.at(-1).reviewedAt), `${label}: lastReviewedAt 取全工作区回忆流末条`);
  }
});
