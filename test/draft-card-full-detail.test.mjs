import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

function functionSource(name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `client.js 缺少 ${name}`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n\s{2,6}(?:async\s+)?function \w+\(/);
  assert.ok(next > 0, `${name} 边界未找到`);
  return src.slice(start, start + 1 + next);
}

const { clpRememberPageView, clpActualPageView, clpResolvePageView } = new Function(`
${functionSource("clpRememberPageView")}
${functionSource("clpActualPageView")}
${functionSource("clpResolvePageView")}
return { clpRememberPageView, clpActualPageView, clpResolvePageView };
`)();

test("BUG-170：草稿卡仍显示摘要预览，但点击进入完整只读详情，不再只切换短预览", () => {
  const pages = src.slice(src.indexOf("function ScreenPages("), src.indexOf("function ScreenErrors("));
  const draftBlock = pages.slice(pages.indexOf("const draftsBlock = draftRows.length"), pages.indexOf("const publishedBlock ="));
  assert.ok(draftBlock.includes('"data-draft-slug": page.slug'), "草稿卡头应标识对应草稿");
  assert.ok(draftBlock.includes('isNew ? t("查看草稿《{0}》全文（待审新草稿）", [name]) : t("查看草稿《{0}》全文（待审页面更新草稿）", [name])'), "草稿卡头的无障碍名称要说明打开全文，并保留新草稿/更新稿状态");
  assert.ok(!draftBlock.includes('"aria-expanded": open') && !draftBlock.includes('"aria-controls": "clp-draft-body-'), "卡头动作是进入详情，不能再把自己标成只控制内联预览展开/折叠的 disclosure");
  assert.ok(draftBlock.includes('"aria-hidden": open ? "false" : "true"') && draftBlock.includes('inert: open ? undefined : ""'), "内联短预览仍只对当前可见的那份开放，其余隐藏且不可聚焦");
  assert.ok(draftBlock.includes('onClick: () => jumpPage(page.slug, "draft")'), "点击任何草稿卡都应进入该页草稿视图详情，更新稿也不能误进旧版");
  assert.ok(!draftBlock.includes("onClick: () => setOpenDraft"), "点击草稿卡头不应只展开或收起列表中有限的摘要预览");
  assert.ok(draftBlock.includes('t("查看全文")') && draftBlock.includes('className: "clp-draft-body"'), "列表内仍保留摘要预览区域和明确全文入口");
  assert.ok(pages.includes("shownIsDraft ? draftPrompt(info.page, slug) : editPrompt(info, slug)"), "草稿详情主按钮应沿用草稿修改提示，已发布详情仍走修订提示");
  assert.ok(pages.includes('shownIsDraft ? t("在对话里继续完善") : t("在对话里改这篇")'), "草稿详情主按钮不能写“改这篇”，应说清继续完善草稿");
  assert.ok(src.includes('fillComposerPrompt(t("请继续完善知识页草稿《{0}》（slug：{1}，id：{2}）。先读草稿，再告诉我你想补什么、怎么组织，等我确认后再用 cl_page_upsert 写入；先不要发布。", [name, page.slug ?? slugFallback, page.id]), onToast);'));
  assert.ok(src.includes('"查看草稿《{0}》全文（待审新草稿）": "Read the full draft “{0}” (new draft awaiting review)"') && src.includes('"查看草稿《{0}》全文（待审页面更新草稿）": "Read the full draft “{0}” (page update draft awaiting review)"') && src.includes('"查看全文": "Read full draft"'), "全文入口及带状态的卡头名称应有英文文案");
  const jumpBlock = pages.slice(pages.indexOf("const jumpPage ="), pages.indexOf("const goTab ="));
  assert.ok(jumpBlock.includes("const nextView = view ?? clpResolvePageView(pageView, target, page).view;") && jumpBlock.includes("setPageView((prev) => clpRememberPageView(prev, target, nextView));"), "显式点草稿卡时必须同步记住草稿视图，后续重渲染/引用刷新才不会退回此前看过的旧版或卡在加载中");
});

test("BUG-170 状态回归：先切过已发布旧版，再点草稿卡仍记住草稿；普通链接跳转保留当前选择", () => {
  const before = { "long-updated-draft": "published" };
  const openingDraft = clpRememberPageView(before, "long-updated-draft", "draft");
  assert.equal(openingDraft["long-updated-draft"], "draft", "显式进入草稿要覆盖此前切到已发布旧版的记忆");
  assert.equal(before["long-updated-draft"], "published", "状态更新不可变，不修改旧对象");
  assert.equal(clpRememberPageView(openingDraft, "long-updated-draft", "draft"), openingDraft, "重复点草稿保持同一选择");
  assert.equal(clpRememberPageView(openingDraft, "long-updated-draft", undefined), openingDraft, "不指定版本的普通跳转沿用当前草稿选择");
  assert.equal(clpRememberPageView(openingDraft, "long-updated-draft", "published")["long-updated-draft"], "published", "用户若在详情主动切回旧版，也要记住这次显式选择");
  assert.deepEqual(clpRememberPageView(undefined, "fresh", "draft"), { fresh: "draft" }, "首次进入也能记住");
});

test("BUG-171：打开草稿全文后发布，刷新不能用旧视图记忆继续标成草稿预览", () => {
  const slug = "fresh-draft";
  const draftSummary = { slug, draft: true, hasDraft: false, title: "草稿标题" };
  const publishedSummary = { slug, draft: false, hasDraft: false, title: "已发布标题" };
  const updatedSummary = { slug, draft: false, hasDraft: true, title: "已发布标题", draftTitle: "更新稿标题" };
  const opened = clpResolvePageView({}, slug, draftSummary);
  const remembered = clpRememberPageView(opened.views, slug, opened.view);
  assert.equal(remembered[slug], "draft", "从草稿卡进入应查看草稿全文");
  const published = clpResolvePageView(remembered, slug, publishedSummary);
  assert.equal(published.view, "published", "已发布且已无待审草稿时，即使之前看过全文也应回到已发布");
  assert.equal(Object.hasOwn(published.views, slug), false, "旧草稿视图记忆应失效，不能留到下次刷新再贴错标签");
  assert.equal(remembered[slug], "draft", "解析不可变，不直接修改 React 旧状态");
  assert.equal(clpResolvePageView({ [slug]: "published" }, slug, publishedSummary).view, "published", "显式选择已发布继续保留");
  assert.equal(clpResolvePageView({ [slug]: "published" }, slug, updatedSummary).view, "published", "仍有新版草稿时，可停留在用户选的已发布版");
  assert.equal(clpResolvePageView({ [slug]: "draft" }, slug, updatedSummary).view, "draft", "仍有待审稿时必须保留用户选的草稿视图");
  assert.equal(clpResolvePageView({}, slug, updatedSummary).view, "draft", "没选过时，有更新稿的页面仍默认预览新稿");
  assert.equal(clpResolvePageView({}, slug, publishedSummary).view, "published", "只有已发布版时正常显示已发布");
  assert.equal(clpResolvePageView({ other: "draft" }, slug, publishedSummary).views.other, "draft", "只清理这一页，其它页记忆不受影响");
  assert.equal(clpActualPageView({ status: "published" }), "published", "后端实际返回已发布版时不能按请求参数当作草稿");
  assert.equal(clpActualPageView({ status: "draft" }), "draft", "仍在审的正文继续按草稿展示");
  assert.equal(clpActualPageView(undefined), "published", "兼容旧响应时安全回退为已发布");

  const pages = src.slice(src.indexOf("function ScreenPages("), src.indexOf("function ScreenErrors("));
  const loadBlock = pages.slice(pages.indexOf("const loadDetail ="), pages.indexOf("useEffect(() => {", pages.indexOf("const loadDetail =")));
  assert.ok(loadBlock.includes("const actualView = clpActualPageView(payload.value?.page);") && loadBlock.includes("setDetail((prev) => ({ ...prev, [slug]: { ...payload.value, view: actualView, requestedView: view, sig } }));") && loadBlock.includes("if (actualView !== view) setPageView((prev) => clpRememberPageView(prev, slug, actualView));"), "详情写入要以响应的真实状态为准，并自动纠正陈旧草稿记忆");
  assert.ok(pages.includes("const resolved = clpResolvePageView(pageView, expanded, page);") && pages.includes("if (resolved.views !== pageView) setPageView(resolved.views);") && pages.includes("loadDetail(expanded, resolved.view);"), "自动轮询发现发布/驳回后应清理旧视图并重拉已发布版");
  assert.ok(pages.includes("const currentView = clpResolvePageView(pageView, slug, pageSummary).view;"), "渲染草稿徽章和提示条前必须先按最新摘要校验记忆");
});

test("BUG-170 数据契约：列表只有短摘要，点开草稿详情才取得未经摘要截断的完整正文", async () => {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
      return nextResolve(specifier, context);
    },
  });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-bug170-"));
  const previousGlobal = process.env.CONTINUE_LEARNING_GLOBAL_DIR;
  const previousState = process.env.CONTINUE_LEARNING_STATE_DIR;
  try {
    const globalDir = path.join(root, "global");
    const wcwd = path.join(root, "demo-project");
    const stateDir = path.join(wcwd, ".continue-learning");
    const learning = path.join(wcwd, "learning");
    fs.mkdirSync(globalDir, { recursive: true });
    fs.mkdirSync(stateDir, { recursive: true });
    fs.mkdirSync(learning, { recursive: true });
    process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
    delete process.env.CONTINUE_LEARNING_STATE_DIR;
    fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [wcwd]: { enabled: true } } }));
    const { openStore } = await import("../src/core/store.mjs");
    const { draftPage, reviewPage } = await import("../src/core/pages.mjs");
    let clock = Date.parse("2026-12-30T08:00:00Z");
    const seed = await openStore(stateDir, { fsync: false, now: () => new Date(clock += 1000) });
    seed.artifactsDir = learning;
    seed.config = { ...seed.config, project: { ...seed.config.project, artifactsDir: learning } };
    seed.saveConfig();

    const freshTail = "结尾暗号「灯下补完最后一段」，只在完整草稿正文最后出现。";
    const freshBody = "# 纯草稿全文\n\n开头先说清楚：这是全新的长草稿，不是已发布页的新修订。" + "中间段落说明一个小概念，并给出充足的前因后果与例子。".repeat(8) + "\n\n" + freshTail;
    draftPage(seed, { title: "一篇很长的新草稿", slug: "long-fresh-draft", body: freshBody });

    const oldTail = "旧版结尾「已经上线的第一版」。";
    const newTail = "新版结尾「待审草稿的最后一段」，点击草稿卡应看到这一句。";
    const oldBody = "# 已有知识页\n\n" + "这是上线版本的正文说明，读者目前看到的是这些内容。".repeat(8) + "\n\n" + oldTail;
    const updated = draftPage(seed, { title: "已有页的新草稿", slug: "long-updated-draft", body: oldBody });
    reviewPage(seed, { id: updated.id, action: "publish", confirm: true });
    const newBody = "# 已有知识页\n\n" + "这是等待确认的新版开头，旧版仍在线，发布前不会替换原文。".repeat(7) + "\n\n" + newTail;
    const pendingUpdated = draftPage(seed, { id: updated.id, title: "已有页的新草稿", slug: "long-updated-draft", body: newBody });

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
    const stateRoute = routes.get("/api/continue-learning/state");
    const detailRoute = routes.get("/api/continue-learning/page-detail");
    const state = (await (await stateRoute({ json: async () => ({ cwd: wcwd }) })).json()).value;
    const rows = new Map(state.pages.map((page) => [page.slug, page]));
    const freshRow = rows.get("long-fresh-draft");
    const updatedRow = rows.get("long-updated-draft");
    assert.ok(freshRow && freshRow.draft === true);
    assert.ok(updatedRow && updatedRow.hasDraft === true);
    assert.ok(freshRow.draftSummary.startsWith("纯草稿全文"), "列表应保留能认出来的短预览开头");
    assert.equal(freshRow.draftSummary.includes(freshTail), false, "列表预览必须仍是短摘要，不应把长文整篇送到首屏状态");
    assert.equal(updatedRow.summary.includes(oldTail), false, "已发布摘要同样是短预览");
    assert.equal(updatedRow.draftSummary.includes(newTail), false, "更新草稿的摘要也只显示开头");
    assert.ok(!Object.hasOwn(freshRow, "body") && !Object.hasOwn(updatedRow, "body"), "列表状态不应携带完整正文");

    const beforeDetail = fs.readFileSync(path.join(stateDir, "pages.jsonl"));
    const freshDetail = (await (await detailRoute({ json: async () => ({ cwd: wcwd, slug: "long-fresh-draft", view: "draft" }) })).json()).value;
    assert.equal(freshDetail.page.body, freshBody, "纯草稿详情应返回完整正文，而非列表摘要");
    assert.ok(freshDetail.page.body.includes(freshTail));
    const updatedDraft = (await (await detailRoute({ json: async () => ({ cwd: wcwd, slug: "long-updated-draft", view: "draft" }) })).json()).value;
    assert.ok(updatedDraft.page.body.includes(newTail), "更新稿从草稿卡进入应直接看到新版全文");
    assert.equal(updatedDraft.page.body.includes(oldTail), false);
    const updatedPublished = (await (await detailRoute({ json: async () => ({ cwd: wcwd, slug: "long-updated-draft", view: "published" }) })).json()).value;
    assert.ok(updatedPublished.page.body.includes(oldTail), "已发布版仍应独立可读，不被查看草稿覆盖");
    assert.equal(updatedPublished.page.body.includes(newTail), false);
    assert.ok(beforeDetail.equals(fs.readFileSync(path.join(stateDir, "pages.jsonl"))), "列表与详情读取前后 pages.jsonl 逐字节不变，不写事件流");

    // BUG-171：用户已打开更新草稿全文，随后在对话里确认发布；新快照只能显示已发布版。
    reviewPage(seed, { id: pendingUpdated.id, action: "publish", confirm: true });
    const freshRoutes = new Map();
    apply({
      effect(fn) { fn(); return () => {}; },
      inject(deps, fn) {
        if (deps.includes("tools")) fn({ effect: (register) => register(), tools: { register() { return () => {}; } } });
        if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register(definition) { freshRoutes.set(definition.path, definition.fetch); return () => {}; } } } });
        return () => {};
      },
      logger: { info() {}, warn() {}, error() {} },
    }, {});
    const afterState = (await (await freshRoutes.get("/api/continue-learning/state")({ json: async () => ({ cwd: wcwd }) })).json()).value;
    const afterRow = afterState.pages.find((page) => page.slug === "long-updated-draft");
    assert.ok(afterRow && !afterRow.draft && !afterRow.hasDraft, "发布后的新列表摘要不再有待审草稿");
    const staleDraftRequest = (await (await freshRoutes.get("/api/continue-learning/page-detail")({ json: async () => ({ cwd: wcwd, slug: "long-updated-draft", view: "draft" }) })).json()).value;
    assert.equal(staleDraftRequest.page.status, "published", "旧视图仍在请求 draft，但后端已无草稿时返回真实已发布版");
    assert.ok(staleDraftRequest.page.body.includes(newTail), "返回的是刚发布的正文，并未回滚成旧发布版");
    assert.equal(staleDraftRequest.page.hasDraft, false);
    const rememberedDraft = clpRememberPageView({}, "long-updated-draft", "draft");
    const resolvedAfterPublish = clpResolvePageView(rememberedDraft, "long-updated-draft", afterRow);
    assert.equal(resolvedAfterPublish.view, "published", "界面必须以后端实际状态/最新摘要纠正为已发布，不再显示草稿预览");
    assert.equal(Object.hasOwn(resolvedAfterPublish.views, "long-updated-draft"), false);
    assert.equal(clpActualPageView(staleDraftRequest.page), "published");
  } finally {
    if (previousGlobal === undefined) delete process.env.CONTINUE_LEARNING_GLOBAL_DIR;
    else process.env.CONTINUE_LEARNING_GLOBAL_DIR = previousGlobal;
    if (previousState === undefined) delete process.env.CONTINUE_LEARNING_STATE_DIR;
    else process.env.CONTINUE_LEARNING_STATE_DIR = previousState;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
