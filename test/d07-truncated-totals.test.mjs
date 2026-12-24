// D07 截断列表不得冒充全量总数：核心与宿主的 total/counts 必须是截断前的全量口径，
// items/ideas/cards/pages 仍是原有排序与默认 limit 的返回子集。
// 单工作区：total/counts 按整个工作区统计（旧 project 标签与空串不再切分范围），
// 旧标签只作为记录来源元数据保留。
// 走真实宿主 apply（工具 + /state 路由），临时工作区隔离，不读真实学习数据。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d07-totals-"));
const globalDir = path.join(root, "global");
fs.mkdirSync(globalDir);
const names = ["search-project", "ideas-project", "state-project", "src-project", "empty-project"];
const dirs = Object.fromEntries(names.map((name) => [name, path.join(root, name)]));
for (const dir of Object.values(dirs)) fs.mkdirSync(path.join(dir, ".continue-learning"), { recursive: true });
delete process.env.CONTINUE_LEARNING_STATE_DIR;
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(
  path.join(globalDir, "global.json"),
  JSON.stringify({ workspaces: Object.fromEntries(Object.values(dirs).map((dir) => [dir, { enabled: true }])) }),
);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") {
      return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { openStore } = await import("../src/core/store.mjs");
const { addIdea, deleteIdea, ideasOverview, listIdeas, updateIdea } = await import("../src/core/ideas.mjs");
const { draftPage, reviewPage } = await import("../src/core/pages.mjs");
const { cardFixture } = await import("./helpers.mjs");

// —— 夹具 A：搜卡（4 张匹配：3 张旧 search-project 标签 + 1 张旧 other-project 标签，同为工作区全量）——
const searchStore = await openStore(path.join(dirs["search-project"], ".continue-learning"), { fsync: false });
for (const [id, updatedAt] of [
  ["s-a", "2026-12-20T00:00:00.000Z"],
  ["s-b", "2026-12-21T00:00:00.000Z"],
  ["s-c", "2026-12-22T00:00:00.000Z"],
]) {
  searchStore.appendCardEvent(
    cardFixture({ id, project: "search-project", front: `间隔复习 ${id}`, back: "夹具", tags: ["检索"], createdAt: updatedAt, updatedAt }),
    "card_created",
  );
}
searchStore.appendCardEvent(cardFixture({ id: "s-other", project: "other-project", front: "间隔复习 other", updatedAt: "2026-12-23T00:00:00.000Z" }), "card_created");

// —— 夹具 B：想法（整个工作区：25 open / 2 verified / 1 refuted / 1 done / 1 已删；传入的旧标签忽略，统一落工作区）——
function seedIdeas(store, project) {
  const ids = [];
  for (let i = 0; i < 27; i += 1) {
    const idea = addIdea(store, { title: `${project} 想法 ${i}`, body: `正文 ${i}`, project });
    ids.push(idea.id);
  }
  updateIdea(store, { id: ids[23], status: "verified" });
  updateIdea(store, { id: ids[24], status: "verified" });
  updateIdea(store, { id: ids[25], status: "refuted" });
  updateIdea(store, { id: ids[26], status: "done" });
  return ids;
}
const ideasStore = await openStore(path.join(dirs["ideas-project"], ".continue-learning"), { fsync: false });
seedIdeas(ideasStore, "ideas-project");
const deletedIdea = addIdea(ideasStore, { title: "ideas-project 待删", project: "ideas-project" });
deleteIdea(ideasStore, { id: deletedIdea.id });
for (let i = 0; i < 2; i += 1) addIdea(ideasStore, { title: `ideas-project 其他项目 ${i}`, project: "other-project" });

// —— 夹具 C：/state（55 张到期旧卡、3 张新卡、今天 52 张去重复习、27 条想法、23 已发布 + 22 草稿）——
const stateStore = await openStore(path.join(dirs["state-project"], ".continue-learning"), { fsync: false });
stateStore.config = { ...stateStore.config, dailyCap: 500, newPerDay: 100, pages: { ...(stateStore.config.pages ?? {}), syncFiles: false } };
stateStore.saveConfig();
const dueIso = new Date(Date.now() - 3600 * 1000).toISOString();
for (let i = 0; i < 55; i += 1) {
  stateStore.appendCardEvent(
    cardFixture({ id: `state-d-${i}`, project: "state-project", front: `到期卡 ${i}`, due: dueIso }),
    "card_created",
  );
}
for (let i = 0; i < 3; i += 1) {
  stateStore.appendCardEvent(
    cardFixture({ id: `state-n-${i}`, project: "state-project", front: `新卡 ${i}`, state: "new", reps: 0, ratingSum: 0, ratingCount: 0 }),
    "card_created",
  );
}
const todayIso = new Date().toISOString();
for (let i = 0; i < 52; i += 1) {
  stateStore.appendReview({ id: `state-r-${i}`, cardId: `state-d-${i}`, project: "state-project", reviewedAt: todayIso, rating: 3, reviewKind: "review" });
}
seedIdeas(stateStore, "state-project");
for (let i = 0; i < 2; i += 1) addIdea(stateStore, { title: `state-project 其他项目 ${i}`, project: "other-project" });
for (let i = 0; i < 23; i += 1) {
  const page = draftPage(stateStore, { title: `已发布 ${i}`, slug: `published-${i}`, body: `正文 ${i}`, project: "state-project" });
  reviewPage(stateStore, { id: page.id, action: "publish", confirm: true });
}
for (let i = 0; i < 22; i += 1) {
  draftPage(stateStore, { title: `草稿 ${i}`, slug: `draft-${i}`, body: `草稿正文 ${i}`, project: "state-project" });
}
for (let i = 0; i < 2; i += 1) {
  const page = draftPage(stateStore, { title: `别的项目 ${i}`, slug: `other-${i}`, body: "别的项目", project: "other-project" });
  reviewPage(stateStore, { id: page.id, action: "publish", confirm: true });
}

// —— 夹具 D：来源检测（5 张可检查来源 + 1 张 self 来源）——
const srcDir = dirs["src-project"];
const srcStore = await openStore(path.join(srcDir, ".continue-learning"), { fsync: false });
for (let i = 0; i < 5; i += 1) {
  fs.writeFileSync(path.join(srcDir, `note-${i}.md`), `文件 ${i}`);
  srcStore.appendCardEvent(
    cardFixture({ id: `src-${i}`, project: "src-project", source: { kind: "note", ref: `note-${i}.md`, title: `笔记 ${i}` } }),
    "card_created",
  );
}
srcStore.appendCardEvent(cardFixture({ id: "src-self", project: "src-project", source: { kind: "self" } }), "card_created");

// —— 宿主 ——
const { apply } = await import("../src/hosts/dsh/index.mjs");
const tools = new Map();
const routes = new Map();
apply(
  {
    effect(fn) { fn(); return () => {}; },
    inject(deps, fn) {
      if (deps.includes("tools")) {
        fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
      }
      if (deps.includes("connection")) {
        fn({ effect: (register) => register(), connection: { fetch: { register(definition) { routes.set(definition.path, definition.fetch); return () => {}; } } } });
      }
      return () => {};
    },
    logger: { info() {}, warn() {}, error() {} },
  },
  {},
);
const execFor = (name) => ({ agent: { session: { id: `d07-${name}`, header: { cwd: dirs[name] } } } });

test("D07 核心：searchCards 仍是旧数组，searchCardsPage 的 total 是截断前全量", () => {
  assert.equal(searchStore.searchCards("间隔", { project: "search-project", limit: 1 }).length, 1, "旧 API 仍返回截断后的数组");
  const page = searchStore.searchCardsPage("间隔", { project: "search-project", limit: 1 });
  assert.equal(page.total, 4, "单工作区：4 张匹配全部计入 total，含旧 other-project 来源卡片");
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].id, "s-other", "排序不变：仍按 updatedAt 倒序，先拿最新");
  assert.deepEqual(searchStore.searchCardsPage("没有这个词", { project: "search-project" }), { total: 0, items: [] });
  assert.deepEqual(searchStore.searchCardsPage("   ", { project: "search-project" }), { total: 0, items: [] });
});

test("D07 cl_search_cards：limit 截断 items 时 total 仍是全工作区匹配数，回执 shape 与排序不变", async () => {
  const tool = tools.get("cl_search_cards");
  const exec = execFor("search-project");
  const limited = await tool.execute({ query: "间隔", project: "search-project", limit: 1 }, exec);
  assert.deepEqual(Object.keys(limited).sort(), ["items", "query", "total"], "有命中时不附加新字段");
  assert.equal(limited.query, "间隔");
  assert.equal(limited.total, 4, "全工作区有 4 张匹配就报 4，不报截断后的 1");
  assert.equal(limited.items.length, 1);
  assert.equal(limited.items[0].id, "s-other", "排序不变：仍按 updatedAt 倒序，最新的是旧 other-project 来源卡片");
  assert.equal(limited.items[0].project, "other-project", "旧项目标签只作来源元数据保留");
  assert.equal(Object.hasOwn(limited, "hint"), false);

  const full = await tool.execute({ query: "间隔", project: "search-project" }, exec);
  assert.equal(full.total, 4);
  assert.equal(full.items.length, 4, "默认 limit 20 不变，4 张全部返回");
  assert.deepEqual(full.items.map((item) => item.id), ["s-other", "s-c", "s-b", "s-a"], "排序仍是 updatedAt 倒序");

  for (const args of [{ project: "missing-project" }, { project: "" }, { allProjects: true }]) {
    const aliased = await tool.execute({ query: "间隔", ...args }, exec);
    assert.equal(aliased.total, 4, `旧项目别名 ${JSON.stringify(args)} 不再切分范围`);
    assert.equal(aliased.items.length, 4);
    assert.equal(Object.hasOwn(aliased, "hint"), false);
  }
  const zero = await tool.execute({ query: "没有这个词", project: "search-project" }, exec);
  assert.equal(zero.total, 0);
  assert.deepEqual(zero.items, []);
  assert.equal(typeof zero.hint, "string");
});

test("D07 核心 ideas：listIdeas 旧行为不变，ideasOverview 给全量 total 与各状态 counts", () => {
  assert.equal(listIdeas(ideasStore, { project: "ideas-project" }).length, 20, "listIdeas 默认 limit 20 不变");
  assert.equal(listIdeas(ideasStore, { project: "ideas-project", limit: 100 }).length, 29, "单工作区：29 条含旧 other-project 标签");
  assert.equal(listIdeas(ideasStore, { project: "ideas-project", status: "verified" }).length, 2);
  assert.equal(listIdeas(ideasStore, { project: "other-project" }).length, 20, "旧项目过滤不再切分，仍返回全工作区并沿用默认 limit 20");
  assert.deepEqual(ideasOverview(ideasStore, { project: "ideas-project" }), {
    total: 29,
    counts: { open: 25, verified: 2, refuted: 1, done: 1 },
  });
  assert.deepEqual(ideasOverview(ideasStore, { project: "ideas-project", status: "verified" }), {
    total: 2,
    counts: { open: 25, verified: 2, refuted: 1, done: 1 },
  });
  assert.equal(ideasOverview(ideasStore, { project: "other-project" }).total, 29);
  assert.ok(!readIds(ideasStore).includes(deletedIdea.id), "已删想法不计入 total/counts");
});
function readIds(store) {
  return listIdeas(store, { limit: 100 }).map((idea) => idea.id);
}

test("D07 cl_ideas：默认 20 条截断时 total/counts 是全工作区全量，按状态过滤只改 total 不改 counts", async () => {
  const tool = tools.get("cl_ideas");
  const exec = execFor("ideas-project");
  const listed = await tool.execute({ project: "ideas-project" }, exec);
  assert.equal(listed.ok, true);
  assert.equal(listed.project, "ideas-project");
  assert.equal(listed.ideas.length, 20, "默认 limit 20 不变");
  assert.equal(listed.total, 29, "total 是全工作区全量 29，不是返回数组的 20");
  assert.deepEqual(listed.counts, { open: 25, verified: 2, refuted: 1, done: 1 });
  assert.ok(listed.ideas.every((idea) => idea.project === "ideas-project"), "回执 project 统一展示当前工作区名，不暴露内部保留键或旧标签");
  assert.ok(!listed.ideas.some((idea) => idea.id === deletedIdea.id), "已删想法仍隐藏");
  const all = await tool.execute({ project: "ideas-project", limit: 100 }, exec);
  assert.equal(all.ideas.length, 29);

  const filtered = await tool.execute({ project: "ideas-project", filter: "verified" }, exec);
  assert.equal(filtered.ideas.length, 2);
  assert.equal(filtered.total, 2);
  assert.deepEqual(filtered.counts, { open: 25, verified: 2, refuted: 1, done: 1 });

  const small = await tool.execute({ project: "ideas-project", limit: 5 }, exec);
  assert.equal(small.ideas.length, 5);
  assert.equal(small.total, 29);
});

test("D07 cl_check_sources：checked/counts 只覆盖实际检查子集，新增 total/truncated 说明全量", async () => {
  const tool = tools.get("cl_check_sources");
  const exec = execFor("src-project");
  const limited = await tool.execute({ project: "src-project", root: srcDir, limit: 1 }, exec);
  assert.equal(limited.checked, 1);
  assert.equal(limited.items.length, 1);
  assert.equal(limited.total, 5);
  assert.equal(limited.truncated, true);
  assert.deepEqual(limited.counts, { ok: 1 }, "counts 仍只统计实际检查的 1 张");

  const full = await tool.execute({ project: "src-project", root: srcDir }, exec);
  assert.equal(full.checked, 5);
  assert.equal(full.total, 5);
  assert.equal(full.truncated, false);
  assert.equal(full.counts.ok, 5);
  assert.ok(full.items.every((item) => item.status === "ok" && typeof item.ref === "string"), "旧 items 结构不变");

  const allScope = await tool.execute({ project: "missing-project", root: srcDir }, execFor("src-project"));
  assert.equal(allScope.checked, 5, "旧项目别名不再切分：仍检查全工作区来源");
  assert.equal(allScope.total, 5);
  const empty = await tool.execute({ project: "empty-project", root: srcDir }, execFor("empty-project"));
  assert.deepEqual(empty, { checked: 0, total: 0, truncated: false, counts: {}, items: [] });
});

test("D07 /state：queue/stages/today/ideas/pages 的截断子集旁边保留全量总数", async () => {
  const stateRoute = routes.get("/api/continue-learning/state");
  assert.equal(typeof stateRoute, "function", "/state 路由应已注册");
  const response = await stateRoute({ json: async () => ({ cwd: dirs["state-project"], sessionId: "d07-state" }) });
  const payload = await response.json();
  assert.equal(payload.ok, true, JSON.stringify(payload.error ?? null));
  const state = payload.value;
  assert.equal(state.project, "state-project");

  // 队列：cards ≤ 20（due+fresh 交错），due.total / new* 为全量口径
  assert.equal(state.queue.cards.length, 20, "queue.cards 仍是 buildQueue limit 20 的预览");
  assert.equal(state.queue.due.total, 55, "due.total 是 55 张到期卡的全量");
  assert.ok(state.queue.cards.length < state.queue.due.total);
  assert.equal(state.queue.newAvailable, 3);
  assert.equal(state.queue.newQuotaLeft, 48);
  assert.equal(state.queue.newLearnable, 3);

  // 阶段：每段只列前 50 行，counts 是全量
  assert.equal(state.stages.review.length, 50);
  assert.equal(state.stages.counts.review, 55);
  assert.equal(state.stages.review.length < state.stages.counts.review, true);
  assert.equal(state.stages.counts.new, 3);
  assert.equal(state.stages.new.length, 3);
  assert.equal(state.stages.counts.learning, 0);
  assert.equal(state.stages.counts.scheduled, 0);

  // 今日：cards 只列最近 50 张，cardCount 是今天去重后的全量张数
  assert.equal(state.today.reviews, 52);
  assert.equal(state.today.cardCount, 52);
  assert.equal(state.today.cards.length, 50);
  assert.ok(state.today.cards.length < state.today.cardCount);

  // 想法：ideas 仍最多 20 条，ideasTotal / ideaCounts 是全工作区全量（旧标签不隐藏、已删隐藏）
  assert.equal(state.ideas.length, 20);
  assert.equal(state.ideasTotal, 29);
  assert.deepEqual(state.ideaCounts, { open: 25, verified: 2, refuted: 1, done: 1 });
  assert.ok(state.ideas.every((idea) => idea.project === "state-project"), "回执 project 统一展示当前工作区名");

  // 知识页：pages 行仍是 20 已发布 + 20 纯草稿；pagesTotal / drafts 是全工作区全量
  assert.equal(state.pages.length, 40);
  assert.equal(state.pages.filter((page) => page.draft !== true).length, 20);
  assert.equal(state.pagesTotal, 25, "pagesTotal 是全工作区已发布页全量（23 + 旧 other-project 来源 2），不是返回数组长度");
  assert.equal(state.drafts, 22, "草稿总数一直是全量，不随 drafts.items 截断");
});
