import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { draftPage, reviewPage, searchPages } from "../src/core/pages.mjs";
import { tempStore } from "./helpers.mjs";

const clientPath = new URL("../client.js", import.meta.url);
const src = fs.readFileSync(clientPath, "utf8");
const hostSrc = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");

function functionSource(name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `client.js 缺少 ${name}`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n\s{2,6}(?:async\s+)?function \w+\(/);
  assert.ok(next > 0, `${name} 边界未找到`);
  return src.slice(start, start + 1 + next);
}

const { clpSearchParts } = new Function(`
${functionSource("clpSearchParts")}
return { clpSearchParts };
`)();

test("P11 字面检索：标题、标签、slug、纯文本正文按词匹配，多词 AND 且英文不区分大小写", async () => {
  const { store } = await tempStore();
  const rank = (overrides) => draftPage(store, { project: "demo-project", ...overrides });
  const publish = (page) => reviewPage(store, { id: page.id, action: "publish", confirm: true });
  publish(rank({ title: "NeedleRank 标题命中", slug: "rank-title", body: "普通正文。" }));
  publish(rank({ title: "标签页", slug: "rank-tags", tags: ["NeedleRank"], body: "普通正文。" }));
  publish(rank({ title: "路径页", slug: "needlerank-slug", body: "普通正文。" }));
  publish(rank({ title: "正文页", slug: "rank-body", body: "这里把 nEeDlErAnK **放在正文** 里。" }));
  const results = searchPages(store, { query: "NEEDLERANK" });
  assert.deepEqual(results.terms, ["needlerank"]);
  assert.equal(results.total, 4);
  assert.deepEqual(results.items.map((row) => row.slug), ["rank-title", "rank-tags", "needlerank-slug", "rank-body"], "标题 > 标签 > slug > 正文");
  assert.deepEqual(results.items.map((row) => row.matchedFields), [["title"], ["tags"], ["slug"], ["body"]]);
  assert.match(results.items[3].snippet, /nEeDlErAnK/, "摘要保留原文大小写，并且 Markdown 标记不进入检索与摘要");
  assert.ok(!results.items[3].snippet.includes("**"));
  assert.ok(results.items.every((row) => row.body === undefined && row.score === undefined), "只返回摘要，不把全文或内部打分带到界面");

  const titleAndTag = searchPages(store, { query: "needlerank 标题" });
  assert.equal(titleAndTag.total, 1);
  assert.equal(titleAndTag.items[0].slug, "rank-title");
  assert.deepEqual(titleAndTag.items[0].matchedFields, ["title"]);
  assert.equal(searchPages(store, { query: "needlerank 不存在的词" }).total, 0, "多个词必须全部命中");
  assert.deepEqual(searchPages(store, { query: "   " }), { query: "", terms: [], total: 0, limit: 40, items: [] });
  assert.equal(searchPages(store, { query: "needle", limit: 2 }).items.length, 2, "限制返回条数但保留真实总数");
  assert.equal(searchPages(store, { query: "needle", limit: 2 }).total, 4);
  assert.throws(() => searchPages(store, { query: "词".repeat(161) }), /E_VALIDATE/);
});

test("P11 字面检索：已发布与待审草稿分列、只搜当前版本与去标记纯文本、不搜驳回/墓碑/旧修订", async () => {
  const { store } = await tempStore();
  const live = draftPage(store, { project: "demo-project", title: "间隔调度：把复习放在遗忘之前", slug: "spaced-scheduling", tags: ["记忆"], body: "# 间隔调度\n\n**主动回忆**比反复重读更有效。" });
  reviewPage(store, { id: live.id, action: "publish", confirm: true });
  draftPage(store, { id: live.id, title: "间隔调度：把复习放在遗忘之前", slug: "spaced-scheduling", tags: ["记忆", "草稿标签"], body: "**主动回忆**比反复重读更有效。更新版里才有番茄钟。" });
  const active = draftPage(store, { project: "demo-project", title: "主动回忆与检索练习", slug: "active-recall", tags: ["学习循环"], body: "先合上书，试着把它从记忆里取出来。" });
  reviewPage(store, { id: active.id, action: "publish", confirm: true });
  const fresh = draftPage(store, { project: "demo-project", title: "先回想，再翻书", slug: "recall-first", tags: ["学习循环"], body: "**全新草稿**里的检索线索。" });

  const tomato = searchPages(store, { query: "番茄钟" });
  assert.equal(tomato.total, 1, "已发布旧正文不含新草稿的词，只出现草稿版本");
  assert.deepEqual({ view: tomato.items[0].view, status: tomato.items[0].status, hasPublished: tomato.items[0].hasPublished, hasDraft: tomato.items[0].hasDraft }, { view: "draft", status: "draft", hasPublished: true, hasDraft: false });
  assert.match(tomato.items[0].snippet, /番茄钟/);
  const both = searchPages(store, { query: "主动回忆" });
  assert.equal(both.total, 3, "主动回忆：已发布旧版、同名新草稿、另一篇已发布页各成一条");
  assert.equal(both.items.filter((row) => row.slug === "spaced-scheduling").length, 2);
  assert.deepEqual(new Set(both.items.filter((row) => row.slug === "spaced-scheduling").map((row) => row.view)), new Set(["published", "draft"]));
  const publishedSpaced = both.items.find((row) => row.slug === "spaced-scheduling" && row.view === "published");
  assert.equal(publishedSpaced.hasDraft, true);
  assert.ok(!publishedSpaced.snippet.includes("番茄钟"), "已发布版本摘要来自已发布正文，不被新草稿污染");
  const newOnly = searchPages(store, { query: "全新草稿" });
  assert.equal(newOnly.total, 1);
  assert.deepEqual({ view: newOnly.items[0].view, hasPublished: newOnly.items[0].hasPublished, id: newOnly.items[0].id }, { view: "draft", hasPublished: false, id: fresh.id });
  assert.equal(searchPages(store, { query: "RECALL-FIRST" }).items[0].slug, "recall-first", "slug 检索不区分英文大小写");
  assert.deepEqual(searchPages(store, { query: "草稿标签" }).items.map((row) => row.view), ["draft"], "标签只取当前版本");
  assert.equal(searchPages(store, { query: "**" }).total, 0, "Markdown 粗体标记不是正文内容");
  assert.equal(searchPages(store, { query: "#" }).total, 0, "Markdown 标题标记不是正文内容");

  const rejected = draftPage(store, { project: "demo-project", title: "被驳回的草稿", slug: "rejected-page", body: "只有驳回词。" });
  reviewPage(store, { id: rejected.id, action: "reject", confirm: true });
  assert.equal(searchPages(store, { query: "驳回词" }).total, 0);
  const gone = draftPage(store, { project: "demo-project", title: "将墓碑的页面", slug: "deleted-page", body: "只有墓碑词。" });
  reviewPage(store, { id: gone.id, action: "publish", confirm: true });
  reviewPage(store, { id: gone.id, action: "delete", confirm: true });
  assert.equal(searchPages(store, { query: "墓碑词" }).total, 0);

  const evolving = draftPage(store, { project: "demo-project", title: "版本页", slug: "versioned-page", body: "第一版正文有旧修订词。" });
  reviewPage(store, { id: evolving.id, action: "publish", confirm: true });
  draftPage(store, { id: evolving.id, title: "版本页", slug: "versioned-page", body: "第二版正文只有当前词。" });
  reviewPage(store, { id: evolving.id, action: "publish", confirm: true });
  const current = searchPages(store, { query: "当前词" });
  assert.equal(current.total, 1);
  assert.equal(current.items[0].view, "published");
  assert.equal(searchPages(store, { query: "旧修订词" }).total, 0, "历史快照不参与检索");
});

test("P11 字面检索：摘要有界且围绕正文首次命中，按最近更新打破同分，全程只读", async () => {
  const { store } = await tempStore();
  const longBody = "开场无关" + "铺垫".repeat(80) + " LarkTarget " + "收束".repeat(40);
  const first = draftPage(store, { project: "demo-project", title: "长正文", slug: "long-body", body: longBody });
  reviewPage(store, { id: first.id, action: "publish", confirm: true });
  const snippet = searchPages(store, { query: "larktarget" }).items[0].snippet;
  assert.ok(snippet.includes("LarkTarget"), "命中词位于原文中部，摘要窗口仍要围绕它");
  assert.ok(snippet.startsWith("…") && snippet.endsWith("…"));
  assert.ok(Array.from(snippet).length <= 114);
  assert.ok(snippet.length < longBody.length, "摘要比全文短");

  const a = draftPage(store, { project: "demo-project", title: "同一关键词甲", slug: "tie-a", body: "同分更新线索" });
  const b = draftPage(store, { project: "demo-project", title: "同一关键词乙", slug: "tie-b", body: "同分更新线索" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  reviewPage(store, { id: b.id, action: "publish", confirm: true });
  store.publishedPages.get(a.id).updatedAt = "2026-12-27T08:00:00.000Z";
  store.publishedPages.get(b.id).updatedAt = "2026-12-28T08:00:00.000Z";
  const tied = searchPages(store, { query: "同分更新线索" });
  assert.deepEqual(tied.items.map((row) => row.slug), ["tie-b", "tie-a"], "相同相关度时最近更新的在前");
  const before = JSON.stringify([...store.publishedPages.values(), ...store.draftPages.values()]);
  searchPages(store, { query: "同分更新线索" });
  assert.equal(JSON.stringify([...store.publishedPages.values(), ...store.draftPages.values()]), before, "检索不得改写原页面");
});

test("P11 高亮：保留原文大小写，多词最长优先，正则特殊字符按字面处理，不改写文本", () => {
  const text = "主动回忆和主动练习，RECALL recall Recall。";
  assert.deepEqual(clpSearchParts(text, ["主动"]), [
    { text: "主动", hit: true }, { text: "回忆和", hit: false }, { text: "主动", hit: true }, { text: "练习，RECALL recall Recall。", hit: false },
  ]);
  assert.deepEqual(clpSearchParts("RECALL recall Recall", ["recall"]), [
    { text: "RECALL", hit: true }, { text: " ", hit: false }, { text: "recall", hit: true }, { text: " ", hit: false }, { text: "Recall", hit: true },
  ]);
  assert.deepEqual(clpSearchParts("abacus a", ["a", "ab"]), [
    { text: "ab", hit: true }, { text: "a", hit: true }, { text: "cus ", hit: false }, { text: "a", hit: true },
  ]);
  const special = "a.b axb [x] (y) $z c++";
  const parts = clpSearchParts(special, ["a.b", "(y)", "c++", "$z"]);
  assert.equal(clpSearchParts(special, ["a.b", "(y)", "c++", "$z"]).map((part) => part.text).join(""), special);
  assert.deepEqual(parts.filter((part) => part.hit).map((part) => part.text), ["a.b", "(y)", "$z", "c++"]);
  assert.deepEqual(clpSearchParts("未带关键词的原文", []), [{ text: "未带关键词的原文", hit: false }]);
  assert.deepEqual(clpSearchParts("", ["a"]), []);
  assert.deepEqual(clpSearchParts("主动回忆", ["无效", "回忆"]), [{ text: "主动", hit: false }, { text: "回忆", hit: true }]);
});

test("P11 界面与字体：只读搜索接入知识库页面，字体层级收敛到同一套", () => {
  assert.ok(/function clpSearchParts\(/.test(src), "客户端提供高亮分段纯函数");
  assert.ok(hostSrc.includes('path: "/api/continue-learning/page-search"'), "宿主注册只读搜索路由");
  const screen = src.slice(src.indexOf("function ScreenPages("), src.indexOf("function ScreenErrors("));
  assert.ok(screen.includes('fetch("/api/continue-learning/page-search"'));
  assert.ok(screen.includes('body: JSON.stringify({ cwd: uiCwd, sessionId: session.sessionId ?? null, query })'));
  assert.ok(screen.includes('role: "search"'));
  assert.ok(screen.includes('onKeyDown: (event) => {'));
  assert.ok(screen.includes('if (event.key === "Escape" && searchText !== "")'));
  assert.ok(screen.includes('searchActive ? searchResultsView : listBody'));
  assert.ok(!screen.includes('setPageView((prev) => ({ ...prev, [row.slug]: row.view }));'), "搜索结果不再绕过 jumpPage 单独记版本，否则跳转时目标稿件的 view 可能没同步");
  assert.match(screen, /const openSearchResult = \(row\) => \{\s+jumpPage\(row\.slug, row\.view\);\s+\};/, "点搜索结果统一走 jumpPage，由它同步记住当前要看的草稿/已发布版本");
  assert.ok(!screen.includes("localStorage") && !screen.includes("sessionStorage"), "搜索词和结果只存在于当前界面状态，不落浏览器存储");

  assert.match(src, /\.clp-root \{ [^}]*font-size: 13px;/);
  assert.match(src, /\.clp-hero h1 \{[^}]*font-size: clamp\(26px, 2\.5vw, 32px\);[^}]*font-weight: 650;/);
  assert.match(src, /\.clp-lead \{[^}]*font-size: 12\.5px;/);
  assert.match(src, /\.clp-sum-value \{[^}]*font-size: 22px;[^}]*font-weight: 650;/);
  assert.match(src, /\.clp-section-head h2 \{[^}]*font-size: 16px;[^}]*font-weight: 650;/);
  assert.match(src, /\.clp-page-title \{[^}]*font-size: 14px;[^}]*font-weight: 650;/);
  assert.match(src, /\.clp-reading \{[^}]*font-size: 13\.5px;/);
  assert.match(src, /\.clp-detail-titlebox h1 \{[^}]*font-size: clamp\(24px, 2\.2vw, 28px\);[^}]*font-weight: 650;/);
  assert.match(src, /\.clp-seg-head h2 \{[^}]*font-size: 16px;[^}]*font-weight: 650;/);
  assert.match(src, /\.clp-related-title h2 \{[^}]*font-size: 16px;[^}]*font-weight: 650;/);
  assert.ok(!src.includes("font-weight: 760;") && !src.includes("font-weight: 770;"), "知识库不再混用旧的重字重标题");
  assert.match(src, /\.clp-search-hit \{[^}]*background: color-mix/);
  assert.match(src, /@media \(max-width: 680px\) \{\s*\.clp-root \{ gap: 16px; \}\s*\.clp-search \{ flex-wrap: wrap; \}/);

  const enBlock = src.slice(src.indexOf("const EN = {"), src.indexOf("const ERROR_TEXT = {"));
  for (const key of ["搜索标题、标签、slug 或正文…", "搜索知识页", "清空搜索", "搜索", "正在查找「{0}」…", "搜索没有完成", "找到 {0} 条匹配结果", "搜索「{0}」", "已发布页的新草稿", "另有待审草稿", "这一页还没有可检索的正文。", "命中：{0}", "标题", "slug", "正文", "已发布页 + 待审草稿 · 按字面匹配", "正在查标题、标签、slug 和正文…", "暂时无法搜索", "没有找到匹配的知识页", "换个关键词或缩短一些试试；这里只查标题、标签、slug 和当前已发布、待审草稿的正文，不搜旧修订。", "已显示前 {0} 条，共 {1} 条；可以换更具体的关键词。", "知识页搜索结果"]) {
    assert.ok(enBlock.includes(`  ${JSON.stringify(key)}: `), `英文词典缺少：${key}`);
  }
});

test("P11 宿主集成：/page-search 只读返回草稿与已发布摘要，拒绝超长与无工作区请求", async () => {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
      return nextResolve(specifier, context);
    },
  });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-p11-host-"));
  const previousGlobal = process.env.CONTINUE_LEARNING_GLOBAL_DIR;
  const previousState = process.env.CONTINUE_LEARNING_STATE_DIR;
  try {
    const globalDir = path.join(root, "global");
    const wcwd = path.join(root, "demo-project");
    const stateDir = path.join(wcwd, ".continue-learning");
    fs.mkdirSync(globalDir, { recursive: true });
    fs.mkdirSync(stateDir, { recursive: true });
    process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
    delete process.env.CONTINUE_LEARNING_STATE_DIR;
    fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [wcwd]: { enabled: true } } }));
    const { openStore } = await import("../src/core/store.mjs");
    let clock = Date.parse("2026-12-28T00:00:00Z");
    const seed = await openStore(stateDir, { fsync: false, now: () => new Date(clock += 1000) });
    const target = draftPage(seed, { title: "间隔调度", slug: "spaced-scheduling", tags: ["记忆方法"], body: "主动回忆比反复重读更有效。" });
    reviewPage(seed, { id: target.id, action: "publish", confirm: true });
    draftPage(seed, { id: target.id, title: "间隔调度", slug: "spaced-scheduling", tags: ["记忆方法"], body: "新版草稿才有番茄钟关键词。" });
    draftPage(seed, { title: "先回想再翻书", slug: "recall-first", tags: ["学习循环"], body: "全新草稿里的检索线索。" });
    const { apply } = await import("../src/hosts/dsh/index.mjs");
    const routes = new Map();
    apply({
      effect(fn) { fn(); return () => {}; },
      inject(deps, fn) {
        if (deps.includes("tools")) fn({ effect: (register) => register(), tools: { register() { return () => {}; } } });
        if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register(definition) { routes.set(definition.path, definition.fetch); return () => {}; } } } });
        return () => {};
      },
      logger: { info() {}, warn() {}, error() {} },
    }, {});
    const route = routes.get("/api/continue-learning/page-search");
    assert.equal(typeof route, "function", "宿主应注册只读搜索路由");
    const call = async (body) => (await route({ json: async () => body })).json();
    const before = JSON.stringify([...seed.publishedPages.values(), ...seed.draftPages.values()]);
    const tomato = await call({ cwd: wcwd, query: "番茄钟" });
    assert.equal(tomato.ok, true);
    assert.equal(tomato.value.total, 1);
    assert.deepEqual({ slug: tomato.value.items[0].slug, view: tomato.value.items[0].view, hasPublished: tomato.value.items[0].hasPublished }, { slug: "spaced-scheduling", view: "draft", hasPublished: true });
    assert.match(tomato.value.items[0].snippet, /番茄钟/);
    assert.equal(tomato.value.items[0].body, undefined);
    const recall = await call({ cwd: wcwd, query: "recall-first" });
    assert.equal(recall.ok, true);
    assert.equal(recall.value.items[0].view, "draft");
    assert.equal(recall.value.items[0].hasPublished, false);
    const tag = await call({ cwd: wcwd, query: "记忆方法" });
    assert.equal(tag.value.total, 2, "标签命中已发布版本和新草稿");
    assert.deepEqual(tag.value.items.map((row) => row.view).sort(), ["draft", "published"]);
    const long = await call({ cwd: wcwd, query: "长".repeat(161) });
    assert.equal(long.ok, false);
    assert.equal(long.error.code, "E_VALIDATE");
    assert.match(long.error.message, /160/);
    const missing = await call({ query: "番茄钟" });
    assert.equal(missing.ok, false);
    assert.equal(missing.error.code, "E_VALIDATE");
    assert.equal(JSON.stringify([...seed.publishedPages.values(), ...seed.draftPages.values()]), before, "路由调用前后页面状态不变");
  } finally {
    if (previousGlobal === undefined) delete process.env.CONTINUE_LEARNING_GLOBAL_DIR;
    else process.env.CONTINUE_LEARNING_GLOBAL_DIR = previousGlobal;
    if (previousState === undefined) delete process.env.CONTINUE_LEARNING_STATE_DIR;
    else process.env.CONTINUE_LEARNING_STATE_DIR = previousState;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
