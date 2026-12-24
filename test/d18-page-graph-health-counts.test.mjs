// D18 知识库页数 / 图谱 / 健康提醒的全量口径与截断列表：
// 1) 核心 pageCounts 给出全量页数/草稿份数；pageHealth.totals.problems 是健康提醒的权威全量（不含待审草稿）。
// 2) /state 的 pages 列表仍截断（20 已发布 + 20 草稿预览），但 pageCounts 不受 limit 影响；
//    待审标记按全部草稿判定，纯草稿行不把「已发布页的新修订」误当纯草稿。
// 3) cl_page_health 的渲染不再把截断后的列表长度当总数；cl_graph 明示只统计已发布页。
// 临时目录隔离，不读真实学习数据；不联网。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d18-counts-"));
const globalDir = path.join(root, "global");
fs.mkdirSync(globalDir);
const dir = path.join(root, "pages-project");
fs.mkdirSync(path.join(dir, ".continue-learning"), { recursive: true });
delete process.env.CONTINUE_LEARNING_STATE_DIR;
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(
  path.join(globalDir, "global.json"),
  JSON.stringify({ workspaces: { [dir]: { enabled: true } } }),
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
const { draftPage, reviewPage, listPages, pageCounts, pageHealth } = await import("../src/core/pages.mjs");
const { cardFixture } = await import("./helpers.mjs");

// —— 核心：全量 pageCounts 与 pageHealth.totals ——
test("D18 核心：pageCounts 给全工作区全量页数/草稿份数，与 listPages 的 total 同口径（旧 project 过滤不再切分）", async () => {
  const { tempStore } = await import("./helpers.mjs");
  const { store } = await tempStore();
  const publish = (slug, project) => {
    const page = draftPage(store, { title: `页 ${slug}`, slug, body: `正文 ${slug}`, project });
    reviewPage(store, { id: page.id, action: "publish", confirm: true });
    return page;
  };
  const a = publish("a", "p1");
  publish("b", "p1");
  publish("c", "p1");
  draftPage(store, { title: "草稿 1", slug: "d1", body: "草稿", project: "p1" });
  draftPage(store, { title: "草稿 2", slug: "d2", body: "草稿", project: "p1" });
  draftPage(store, { id: a.id, title: "页 a", body: "新修订", project: "p1" }); // 已发布页上的待审修订
  publish("other", "p2");
  draftPage(store, { title: "别的项目草稿", slug: "other-draft", body: "草稿", project: "p2" });
  draftPage(store, { title: "通用区草稿", slug: "generic-draft", body: "草稿", project: null });

  const expected = { published: 4, drafts: 5, draftsOnPublished: 1, draftOnly: 4, total: 8 };
  const p1 = pageCounts(store, { project: "p1" });
  assert.deepEqual(p1, expected, "单工作区：旧 p1 标签不再切分；待审修订算草稿份数、不重复计页");
  for (const project of ["p1", "p2", undefined, null]) {
    assert.deepEqual(pageCounts(store, { project }), expected, `project=${String(project)} 仍是全工作区口径`);
  }
  assert.equal(p1.published, listPages(store, { project: "p1", status: "published", limit: 1 }).total, "published 与 listPages(published) 的 total 一致");
  assert.equal(p1.drafts, listPages(store, { project: "p1", status: "draft", limit: 1 }).total, "drafts 与 listPages(draft) 的 total 一致");

  const all = pageCounts(store);
  assert.deepEqual(all, expected, "省略 project=整个工作区");
  assert.equal(all.published, listPages(store, { status: "published", limit: 1 }).total);
  assert.equal(all.drafts, listPages(store, { status: "draft", limit: 1 }).total);

  const generic = pageCounts(store, { project: null });
  assert.deepEqual(generic, expected, "project:null 不再只数通用区页面，仍是整个工作区");
  assert.equal(generic.published, listPages(store, { project: null, status: "published", limit: 1 }).total);
  assert.equal(generic.drafts, listPages(store, { project: null, status: "draft", limit: 1 }).total);
});

test("D18 核心：pageHealth.totals 不受 limit 影响，problems 是健康提醒全量且不含待审草稿", async () => {
  const { tempStore } = await import("./helpers.mjs");
  const { store, dir: stateDir } = await tempStore();
  for (const slug of ["h1", "h2", "h3"]) {
    const page = draftPage(store, { title: `健康 ${slug}`, slug, body: "无链接无卡", project: "hp" });
    reviewPage(store, { id: page.id, action: "publish", confirm: true });
  }
  for (let i = 0; i < 3; i += 1) {
    store.appendCardEvent(cardFixture({ id: `hc-${i}`, project: "hp", front: `没挂页的卡 ${i}` }), "card_created");
  }
  for (let i = 0; i < 2; i += 1) draftPage(store, { title: `待审 ${i}`, slug: `hd-${i}`, body: "草稿", project: "hp" });
  // 让磁盘投影检查有真实基准目录：空目录 → 根脚手架 4 项缺失 + 已发布页投影全部缺失。
  const knowledgeDir = path.join(stateDir, "learning");
  fs.mkdirSync(knowledgeDir, { recursive: true });
  store.artifactsDir = knowledgeDir;

  const full = pageHealth(store, { project: "hp", limit: 100 });
  assert.equal(full.totals.orphanPages, 3);
  assert.equal(full.totals.orphanCards, 3);
  assert.equal(full.totals.drafts, 2, "待审草稿只计入 drafts");
  assert.equal(full.totals.projectionMissing, 3, "3 张已发布页都没有磁盘投影");
  assert.equal(full.totals.projectionRootMissing, 4, "根 index/log/graph/.cards 脚手架 4 项缺失");
  const expectedProblems = full.totals.orphanPages + full.totals.brokenLinks + full.totals.stalePages + full.totals.orphanCards
    + full.totals.projectionMissing + full.totals.projectionStale + full.totals.projectionOutdated + full.totals.projectionRootMissing;
  assert.equal(full.totals.problems, expectedProblems, "problems = 全部健康问题 + 磁盘投影问题（含根脚手架缺失）");
  assert.equal(full.totals.problems, 13, "3 孤儿页 + 3 孤儿卡 + 3 缺失投影 + 4 根脚手架缺失；2 份草稿不计入");

  const limited = pageHealth(store, { project: "hp", limit: 1 });
  assert.deepEqual(limited.totals, full.totals, "limit=1 时 totals 仍是全量");
  assert.equal(limited.orphanPages.length, 1, "列表仍按 limit 截断");
  assert.equal(limited.orphanCards.length, 1);
  assert.equal(limited.truncated, true, "既有 truncated 布尔仍表示有列表被截断");

  // 只新增一份草稿：problems 不变，草稿数 +1（健康提醒不把待审草稿计为问题）。
  draftPage(store, { title: "新草稿", slug: "hd-new", body: "草稿", project: "hp" });
  const after = pageHealth(store, { project: "hp", limit: 100 });
  assert.equal(after.totals.drafts, 3);
  assert.equal(after.totals.problems, full.totals.problems, "草稿增减不影响健康提醒全量");
});

// —— 宿主：/state、cl_page_health、cl_graph ——
const BASE = Date.parse("2026-12-01T00:00:00.000Z");
let currentMs = BASE;
const pageStore = await openStore(path.join(dir, ".continue-learning"), { fsync: false, now: () => new Date(currentMs) });
const publishedIds = {};
for (let i = 0; i <= 22; i += 1) {
  currentMs = BASE + i * 1000;
  const page = draftPage(pageStore, {
    title: `页面 P${i}`,
    slug: `page-p${i}`,
    project: "pages-project",
    body: i === 3 ? "链到 [[page-p22]]" : `正文 ${i}`,
  });
  reviewPage(pageStore, { id: page.id, action: "publish", confirm: true });
  publishedIds[i] = page.id;
}
// 已发布页上的新修订（待审草稿，与已发布页同 id、同 slug）
currentMs = BASE + 100 * 1000;
draftPage(pageStore, { id: publishedIds[0], title: "页面 P0", body: "修订 p0", project: "pages-project" });
currentMs = BASE + 101 * 1000;
draftPage(pageStore, { id: publishedIds[22], title: "页面 P22", body: "修订 p22", project: "pages-project" });
// 20 份纯草稿（时间都晚于 P0/P22 的修订，占满 drafts 预览前 20）
for (let i = 0; i < 20; i += 1) {
  currentMs = BASE + (110 + i) * 1000;
  draftPage(pageStore, { title: `纯草稿 ${i}`, slug: `draft-d${i}`, body: `草稿正文 ${i}`, project: "pages-project" });
}
// 最新的一份修订落在 P1（P1 不在已发布预览前 20）→ 旧逻辑会把它当纯草稿行展示
currentMs = BASE + 200 * 1000;
draftPage(pageStore, { id: publishedIds[1], title: "页面 P1", body: "修订 p1", project: "pages-project" });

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
const exec = { agent: { session: { id: "d18-state", header: { cwd: dir } } } };

test("D18 /state：pages 预览行仍截断，但 pageCounts / 待审标记 / 纯草稿归属按全量数据判定", async () => {
  const stateRoute = routes.get("/api/continue-learning/state");
  assert.equal(typeof stateRoute, "function", "/state 路由应已注册");
  const response = await stateRoute({ json: async () => ({ cwd: dir, sessionId: "d18-state" }) });
  const payload = await response.json();
  assert.equal(payload.ok, true, JSON.stringify(payload.error ?? null));
  const state = payload.value;
  assert.equal(state.project, "pages-project");

  assert.deepEqual(
    state.pageCounts,
    { published: 23, drafts: 23, draftsOnPublished: 3, draftOnly: 20, total: 43 },
    "全量：23 已发布 + 20 纯草稿；草稿份数 = 20 纯草稿 + 3 份新修订；总页数不含重复修订",
  );
  assert.equal(state.pagesTotal, 23, "pagesTotal 仍是已发布全量");
  assert.equal(state.drafts, 23, "drafts 是待审草稿份数全量");

  // 预览行仍受限：20 条已发布（page-p3..page-p22）+ drafts 预览前 20 中过滤掉 P1 修订 → 19 条纯草稿。
  assert.equal(state.pages.length, 39, "列表仍是预览截断后的 39 行，不是全量 43 页");
  const publishedRows = state.pages.filter((page) => page.draft !== true);
  const draftRows = state.pages.filter((page) => page.draft === true);
  assert.equal(publishedRows.length, 20);
  assert.equal(draftRows.length, 19, "P1 的新修订不是纯草稿，不能混进 draft:true 行");
  assert.ok(draftRows.every((page) => page.slug.startsWith("draft-d")), "草稿行只包含从未发布过的纯草稿");
  assert.equal(draftRows.some((page) => page.slug === "page-p1" || page.slug === "page-p0"), false, "已发布页的修订不得冒充纯草稿行");

  const p22 = publishedRows.find((page) => page.slug === "page-p22");
  assert.ok(p22, "最新的已发布页在预览行内");
  assert.equal(p22.hasDraft, true, "待审标记按全部草稿判定：P22 的修订不在 drafts 前 20，仍要标 hasDraft");
  assert.ok(p22.draftUpdatedAt, "带真实的草稿更新时间");

  const p3 = publishedRows.find((page) => page.slug === "page-p3");
  assert.equal(p3.hasDraft, false);
  assert.equal(p3.draftUpdatedAt, null);

  // 图谱统计一直是全量已发布页口径，与截断后的 pages 行数不同。
  assert.equal(state.graphStats.pages, 23, "graphStats.pages 是全量已发布页数");
  assert.equal(state.graphStats.nodes.length, 23, "图谱节点全量返回");
  assert.equal(state.graphStats.links, 1);
  assert.equal(state.graphStats.unresolved, 0);
  assert.equal(state.graphStats.isolated, 22, "只有 page-p22 有反向链接");
  assert.equal(state.graphStats.isolated, state.health.totals.orphanPages, "图谱孤页与健康孤儿页同口径（BUG-101）");

  // 健康提醒：全量 totals 与截断后的展示列表分开返回。
  assert.equal(state.health.totals.drafts, 23);
  assert.equal(state.health.totals.orphanPages, 22);
  assert.equal(state.health.orphanPages.length, 3, "状态接口的孤儿页列表仍是最多 3 条预览");
  assert.equal(state.health.listed.orphanPages, 3, "listed 是实际返回条数");
  const t = state.health.totals;
  const sum = t.orphanPages + t.brokenLinks + t.stalePages + t.orphanCards
    + t.projectionMissing + t.projectionStale + t.projectionOutdated + t.projectionRootMissing;
  assert.equal(t.problems, sum, "健康提醒全量 = 全部健康问题 + 投影问题，且不含待审草稿");
});

test("D18 cl_page_health：渲染的截断提示用 totals 全量，不用截断后的列表长度", async () => {
  const tool = tools.get("cl_page_health");
  assert.ok(tool, "cl_page_health 工具应已注册");
  const value = await tool.execute({ project: "pages-project", limit: 1 }, exec);
  assert.equal(value.orphanPages.length, 1, "执行结果仍按 limit 截断");
  assert.equal(value.totals.orphanPages, 22, "totals 是全量");
  const rendered = tool.output.render({ project: "pages-project", limit: 1 }, value).map((part) => part.text).join("\n");
  assert.match(rendered, /仅列出前 1 条，共 22 条/, "截断提示报全量 22 条");
  assert.doesNotMatch(rendered, /共 1 条|共 20 条/, "不拿返回数组长度冒充总数");

  const defaulted = await tool.execute({ project: "pages-project" }, exec);
  assert.equal(defaulted.orphanPages.length, 20, "默认 limit 仍是 20");
  const renderedDefault = tool.output.render({ project: "pages-project" }, defaulted).map((part) => part.text).join("\n");
  assert.match(renderedDefault, /仅列出前 5 条，共 22 条/, "默认 limit=20 时仍以 totals 报 22 条");
  assert.match(renderedDefault, /孤儿页 22 /, "汇总行用全量 22");
});

test("D18 cl_graph：渲染明示只统计已发布页、不含草稿，且页数是全量", async () => {
  const tool = tools.get("cl_graph");
  assert.ok(tool, "cl_graph 工具应已注册");
  const value = await tool.execute({ project: "pages-project" }, exec);
  assert.equal(value.nodes, 23, "graphMermaidBy 的 nodes 是全量已发布页数（不是返回行数）");
  const rendered = tool.output.render({ project: "pages-project" }, value).map((part) => part.text).join("\n");
  assert.match(rendered, /共 23 页/);
  assert.match(rendered, /仅已发布页，不含草稿/);
  assert.equal((rendered.match(/n_page_p\d+\[/g) ?? []).length, 23, "Mermaid 里 23 张已发布页都在");
});
