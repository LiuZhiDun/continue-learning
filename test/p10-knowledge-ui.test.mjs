import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { plainTextExcerpt, linkContexts, parseLinks, pageHealthForPage } from "../src/core/pages.mjs";
import { ideaKeywords, relatedIdeasForPage, addIdea, updateIdea } from "../src/core/ideas.mjs";

const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

function functionSource(name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `client.js 缺少 ${name}`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n\s{2,6}(?:async\s+)?function \w+\(/);
  assert.ok(next > 0, `${name} 边界未找到`);
  return src.slice(start, start + 1 + next);
}

const uiHelpers = new Function("t", `
${["latestDraftForUi", "clpGlyph", "clpShortTitle", "clpShortTime", "clpPreviewText", "clpEdge", "clpEscAction", "clpFocusTransition", "clpTabTransition", "clpRevisionKind", "clpRevisionChain"].map(functionSource).join("\n")}
return { latestDraftForUi, clpGlyph, clpShortTitle, clpShortTime, clpPreviewText, clpEdge, clpEscAction, clpFocusTransition, clpTabTransition, clpRevisionKind, clpRevisionChain };
`) ((text) => text);

function componentSource(name) {
  const start = src.indexOf(`    function ${name}(`);
  assert.ok(start >= 0, `client.js 缺少 ${name}`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n {4}function \w+\(/);
  assert.ok(next > 0, `${name} 边界未找到`);
  return src.slice(start, start + 1 + next);
}

test("P10 摘要：纯文本派生去掉 Markdown 标记，按字符截断且不改原文", () => {
  const md = "# 标题\n\n先看 **重点** 和 `code`，再读 [文章](https://example.com)。\n\n![图](a.png)\n\n- 一\n- 二\n\n```js\nsecret()\n```";
  assert.equal(plainTextExcerpt(md, 100), "标题 先看 重点 和 code，再读 文章。 图 一 二");
  assert.ok(plainTextExcerpt(md).length <= 96);
  assert.equal(Array.from(plainTextExcerpt("😀".repeat(10), 5)).length, 5);
  assert.equal(plainTextExcerpt("😀".repeat(10), 5), "😀😀😀😀…");
  assert.equal(plainTextExcerpt("", 10), "");
  assert.ok(md.includes("**重点**"), "派生摘要不得改写正文");
});

test("P10 页面卡片：宿主摘要开头的重复标题只显示一次，并保持纯函数不改原值", () => {
  assert.equal(uiHelpers.clpPreviewText("间隔调度：把复习放在遗忘之前", "间隔调度：把复习放在遗忘之前 一句话：在快要忘记时回想。"), "一句话：在快要忘记时回想。");
  assert.equal(uiHelpers.clpPreviewText("另一页", "间隔调度：把复习放在遗忘之前 一句话：仍在。"), "间隔调度：把复习放在遗忘之前 一句话：仍在。");
  assert.equal(uiHelpers.clpPreviewText("只有标题", "只有标题"), "");
  assert.equal(uiHelpers.clpPreviewText("", " 摘要 "), "摘要");
});

test("P10 页面库：草稿与已发布区块只在同一个根容器里渲染一次", () => {
  const screen = componentSource("ScreenPages");
  const pagesBranch = screen.slice(screen.indexOf('if (tab === "pages") {'), screen.indexOf('if (tab === "relations")'));
  assert.ok(pagesBranch.includes("tabsView(),\n            body,"), "页面库根容器应复用 body，避免把草稿/已发布列表重复渲染");
  assert.equal((pagesBranch.match(/\bdraftsBlock\b/g) ?? []).length, 2, "只应有定义与 body 包装两处引用");
  assert.equal((pagesBranch.match(/\bpublishedBlock\b/g) ?? []).length, 2, "只应有定义与 body 包装两处引用");
});

test("P10 关系上下文：只取首次有效提及，忽略代码示例，别名与标题替换为可读文本", () => {
  const body = "开头一行，[[alpha|透明别名]] 被提到。\n- 第二行 `[[inline-code]]` 不算。\n```txt\n[[fenced-code]]\n```\n再提 [[alpha]] 和 [[beta]]。";
  assert.deepEqual(parseLinks(body), ["alpha", "beta"]);
  assert.deepEqual(linkContexts(body, { alpha: "甲", beta: "乙" }), {
    alpha: "开头一行，透明别名 被提到。",
    beta: "再提 甲 和 乙。",
  });
  assert.deepEqual(linkContexts(body, new Map([["beta", "乙页"]])).beta, "再提 alpha 和 乙页。");
  assert.deepEqual(linkContexts("只有 `[[code-only]]`。"), {});
  const long = linkContexts("[[gamma]] " + "很长的正文".repeat(80), { gamma: "γ" }).gamma;
  assert.ok(Array.from(long).length <= 180 && long.endsWith("…"));
});

test("P10 关系上下文：超长单行的窗口围绕首次链接居中，不再只截行首", () => {
  const body = "前言".repeat(120) + " [[target|透明别名]] " + "后文".repeat(120);
  const context = linkContexts(body, { target: "不应盖过显式别名" });
  assert.ok(context.target.includes("透明别名"));
  assert.ok(context.target.includes("前言") && context.target.includes("后文"));
  assert.ok(Array.from(context.target).length <= 180);
  assert.ok(context.target.startsWith("…") && context.target.endsWith("…"));
  const titleContext = linkContexts("前 ".repeat(100) + "[[target]]" + " 后".repeat(100), { target: "可读标题" });
  assert.ok(titleContext.target.includes("可读标题"));
  assert.ok(titleContext.target.includes("前") && titleContext.target.includes("后"));
  assert.ok(Array.from(titleContext.target).length <= 180);
});

test("P10 线索：只认保守关键词重叠，透明给出命中词，不混入非 open 或无关想法", () => {
  const keywords = ideaKeywords("为什么 这个 问题 the and 间隔调度，主动回忆 2026");
  assert.ok(keywords.has("间隔") && keywords.has("调度") && keywords.has("主动") && keywords.has("回忆"));
  assert.ok(!keywords.has("为什") && !keywords.has("什么") && !keywords.has("问题") && !keywords.has("the") && !keywords.has("2026"));
  const page = { title: "间隔调度：把复习放在遗忘之前", body: "主动回忆比反复重读更有效。" };
  const ideas = [
    { id: "weak", status: "open", title: "怎样复习", body: "随便看看。", updatedAt: "2026-12-27T10:00:00Z" },
    { id: "related", status: "open", title: "间隔调度与主动回忆", body: "按遗忘之前的节奏安排。", updatedAt: "2026-12-26T10:00:00Z" },
    { id: "done", status: "done", title: "间隔调度与主动回忆", body: "已经整理。", updatedAt: "2026-12-27T11:00:00Z" },
    { id: "unrelated", status: "open", title: "周末去爬山", body: "带好水和防晒用品。", updatedAt: "2026-12-27T12:00:00Z" },
  ];
  const hits = relatedIdeasForPage(page, ideas, { limit: 2 });
  assert.deepEqual(hits.map((idea) => idea.id), ["related"]);
  assert.ok(hits[0].matchedKeywords.includes("间隔"));
  assert.ok(hits[0].matchedKeywords.includes("主动回忆") === false, "命中词粒度是中文 bigram 或完整英文词");
  assert.ok(hits[0].matchedKeywords.includes("主动") && hits[0].matchedKeywords.includes("回忆"));
  assert.deepEqual(hits[0].matchedPhrases, ["间隔调度", "主动回忆", "遗忘"]);
  assert.ok(hits[0].matchedPhrases.every((phrase) => Array.from(phrase).length >= 2), "相邻命中片段应合成可读短语，不把单字或碎片当展示词");
  assert.equal(ideas[1].matchedKeywords, undefined, "只读派生不得回写原想法");
  assert.equal(ideas[1].matchedPhrases, undefined, "可读短语同样只是只读派生");
  const concrete = relatedIdeasForPage(
    { title: "费曼复述与知识链接", body: "用大白话讲给新手听，讲不顺的地方先回去补素材。" },
    [{ id: "say", status: "open", title: "先学 3 张新卡，再用费曼复述讲给新手听", body: "用输出倒逼理解：讲不顺的地方就是今天要补的点。" }],
  )[0];
  assert.ok(concrete.matchedPhrases.includes("费曼复述") && concrete.matchedPhrases.includes("讲给新手听"));
  assert.ok(!concrete.matchedPhrases.includes("复述"), "已被更长短语包含的碎片不重复列");
  assert.ok(!["曼复", "手听", "给新", "讲不顺的地"].some((fragment) => concrete.matchedPhrases.includes(fragment)));
  assert.deepEqual(relatedIdeasForPage({ title: "", body: "" }, ideas), []);
});

test("P10 默认草稿：按草稿自身时间选最新，不被已发布版更新时间误导，并兼容旧字段", () => {
  const pick = uiHelpers.latestDraftForUi;
  assert.equal(pick([]), null);
  assert.equal(pick([{ slug: "pub", updatedAt: "2026-12-27T23:00:00Z" }]), null);
  const pages = [
    { slug: "old-pub-new-draft", hasDraft: true, updatedAt: "2026-12-27T23:00:00Z", draftUpdatedAt: "2026-12-25T10:00:00Z" },
    { slug: "new-pure-draft", draft: true, updatedAt: "2026-12-26T09:00:00Z", draftUpdatedAt: "2026-12-26T09:00:00Z" },
    { slug: "legacy-draft", draft: true, updatedAt: "2026-12-24T09:00:00Z" },
  ];
  assert.equal(pick(pages).slug, "new-pure-draft");
  assert.equal(pick([{ slug: "newer-pub-older-draft", hasDraft: true, updatedAt: "2026-12-27T23:00:00Z", draftUpdatedAt: "2026-12-20T09:00:00Z" }, { slug: "draft", draft: true, updatedAt: "2026-12-21T09:00:00Z", draftUpdatedAt: "2026-12-21T09:00:00Z" }]).slug, "draft");
  assert.equal(pick([{ slug: "legacy", hasDraft: true, updatedAt: "2026-12-24T09:00:00Z", draftUpdatedAt: null }]).slug, "legacy");
  assert.equal(pick(null), null);
});

test("P10 文本格式化：短标题、首字与相对时间稳定且不抛异常", () => {
  assert.equal(uiHelpers.clpShortTitle("间隔调度：把复习放在遗忘之前"), "间隔调度");
  assert.equal(uiHelpers.clpShortTitle("A：前缀太短时保留完整标题"), "A：前缀太短时保留完整标题");
  assert.equal(uiHelpers.clpShortTitle("  没有冒号  "), "没有冒号");
  assert.equal(uiHelpers.clpShortTitle(null), "");
  assert.equal(uiHelpers.clpGlyph("  间隔调度"), "间");
  assert.equal(uiHelpers.clpGlyph("📚 学习"), "📚");
  assert.equal(uiHelpers.clpGlyph("  "), "知");
  assert.equal(uiHelpers.clpShortTime(""), "");
  assert.equal(uiHelpers.clpShortTime("不是时间"), "不是时间");
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [2026, 11, 27, 22, 0, 0])); }
    static now() { return new RealDate(2026, 11, 27, 22, 0, 0).getTime(); }
  }
  globalThis.Date = FixedDate;
  try {
    assert.equal(uiHelpers.clpShortTime(new RealDate(2026, 11, 27, 9, 5).toISOString()), "09:05");
    assert.equal(uiHelpers.clpShortTime(new RealDate(2026, 11, 27, 9, 5).toISOString(), true), "今天 09:05");
    assert.equal(uiHelpers.clpShortTime(new RealDate(2026, 10, 12, 20, 30).toISOString()), "11-12 20:30");
    assert.equal(uiHelpers.clpShortTime(new RealDate(2026, 10, 12, 20, 30).toISOString(), true), "11-12 20:30");
    assert.equal(uiHelpers.clpShortTime(new RealDate(2025, 10, 12, 20, 30).toISOString()), "2025-11-12");
  } finally {
    globalThis.Date = RealDate;
  }
});

test("P10 关系图连线：从节点边界向外留白，方向对称，同点退化不产生 NaN", () => {
  const from = { x: 100, y: 100, hw: 50, hh: 20 };
  const to = { x: 300, y: 100, hw: 50, hh: 20 };
  assert.deepEqual(uiHelpers.clpEdge(from, to, 5), { x: 155, y: 100 });
  assert.deepEqual(uiHelpers.clpEdge(to, from, 5), { x: 245, y: 100 });
  assert.deepEqual(uiHelpers.clpEdge(from, from, 5), { x: 100, y: 100 });
  const end = uiHelpers.clpEdge(from, { x: 260, y: 180, hw: 40, hh: 30 }, 6);
  assert.ok(Number.isFinite(end.x) && Number.isFinite(end.y));
  assert.ok(end.x > from.x && end.y > from.y && end.x < 260 && end.y < 180);
  assert.ok(end.x >= 100 + 50 || end.y >= 100 + 20, "终点应已离开起点矩形");
});

test("P10 键盘与修订口径：Esc 退出详情或焦点；旧稿快照不被误标为首次发布，对比跟随下一版", () => {
  const esc = uiHelpers.clpEscAction;
  assert.equal(esc({ expanded: "spaced-scheduling", tab: "relations", focusSlug: "spaced-scheduling" }), "exit-detail");
  assert.equal(esc({ expanded: null, tab: "relations", focusSlug: "spaced-scheduling" }), "clear-focus");
  assert.equal(esc({ expanded: null, tab: "pages", focusSlug: "spaced-scheduling" }), "none");
  assert.equal(esc({ expanded: null, tab: "relations", focusSlug: null }), "none");
  assert.equal(esc(), "none");

  const kind = uiHelpers.clpRevisionKind;
  assert.equal(kind({ current: true, revision: 4, status: "draft" }), "current");
  assert.equal(kind({ revision: 1, status: "draft" }), "draft");
  assert.equal(kind({ revision: 1, status: "rejected" }), "unpublished");
  assert.equal(kind({ revision: 1, status: "published" }), "first-published");
  assert.equal(kind({ revision: 2, status: "published" }), "published");
  assert.equal(kind({ revision: 2, status: null }), "other");

  const stored = [
    { revision: 1, status: "draft", body: "第一版草稿", at: "2026-12-26T01:00:00Z" },
    { revision: 3, status: "published", body: "第三版发布", at: "2026-12-27T01:00:00Z" },
    { revision: 2, status: "published", body: "第二版发布", at: "2026-12-26T02:00:00Z" },
  ];
  const currentDraft = { revision: 4, status: "draft", body: "第四版草稿", at: "2026-12-28T01:00:00Z", current: true };
  const chain = uiHelpers.clpRevisionChain(currentDraft, stored);
  assert.deepEqual(chain.map((row) => row.revision), [4, 3, 2, 1]);
  assert.deepEqual(chain.map(kind), ["current", "published", "published", "draft"]);
  // 对列表中 index 的历史行，下一版是 index-1：rev1→rev2、rev3→当前rev4，绝不拿rev1直接对比rev4。
  assert.equal(chain[3].body, "第一版草稿");
  assert.equal(chain[2].body, "第二版发布");
  assert.equal(chain[1].body + "→" + chain[0].body, "第三版发布→第四版草稿");
  assert.deepEqual(stored.map((row) => row.revision), [1, 3, 2], "不得就地改动入参顺序");

  const viewPublished = { revision: 2, status: "published", body: "第二版发布", current: true };
  const chainFromPublished = uiHelpers.clpRevisionChain(viewPublished, [
    { revision: 1, status: "draft", body: "第一版草稿" },
    { revision: 2, status: "published", body: "第二版发布（旧快照副本）" },
  ]);
  assert.deepEqual(chainFromPublished.map((row) => row.revision), [2, 1], "当前显示版与同号旧快照只保留当前版");
  assert.equal(chainFromPublished[0], viewPublished);
});

test("P10 上下文导航：详情进入关系图/健康保留来源页，关系图换焦点不丢上下文", () => {
  const move = uiHelpers.clpTabTransition;
  const escape = uiHelpers.clpEscAction;
  assert.deepEqual(move({ key: "relations", expanded: "feynman-links" }), { pageContextSlug: "feynman-links", focusSlug: "feynman-links" });
  assert.deepEqual(move({ key: "health", expanded: "feynman-links" }), { pageContextSlug: "feynman-links", focusSlug: null });
  assert.deepEqual(move({ key: "relations", pageContextSlug: "feynman-links", focusSlug: null }), { pageContextSlug: "feynman-links", focusSlug: "feynman-links" });
  assert.deepEqual(move({ key: "relations", pageContextSlug: "feynman-links", focusSlug: "active-recall" }), { pageContextSlug: "feynman-links", focusSlug: "active-recall" }, "已换到邻居后不因重选当前页签丢掉焦点");
  assert.deepEqual(move({ key: "health", pageContextSlug: "feynman-links", focusSlug: "active-recall" }), { pageContextSlug: "feynman-links", focusSlug: null });
  assert.deepEqual(move({ key: "pages", expanded: "feynman-links" }), { pageContextSlug: null, focusSlug: null });
  assert.deepEqual(move({ key: "relations", pageContextSlug: null, focusSlug: "active-recall" }), { pageContextSlug: null, focusSlug: "active-recall" }, "没有来源页时保留普通关系图焦点");
  assert.equal(escape({ tab: "health", pageContextSlug: "feynman-links" }), "exit-context");
  assert.equal(escape({ tab: "relations", pageContextSlug: "feynman-links", focusSlug: "feynman-links" }), "clear-focus", "关系图先清焦点，上下文留给下一次 Esc");
  assert.equal(escape({ tab: "relations", pageContextSlug: "feynman-links", focusSlug: null }), "exit-context");
  assert.equal(escape({ expanded: "feynman-links", tab: "health", pageContextSlug: "feynman-links" }), "exit-detail");
  const focus = uiHelpers.clpFocusTransition;
  const afterFirstEsc = focus({ action: escape({ tab: "relations", pageContextSlug: "feynman-links", focusSlug: "active-recall" }), focusSlug: "active-recall", pageContextSlug: "feynman-links" });
  assert.deepEqual(afterFirstEsc, { focusSlug: null, pageContextSlug: "feynman-links" }, "第一次 Esc 只清临时焦点，来源上下文留给下一次 Esc");
  assert.equal(escape({ tab: "relations", pageContextSlug: afterFirstEsc.pageContextSlug, focusSlug: afterFirstEsc.focusSlug }), "exit-context");
  assert.deepEqual(focus({ action: "exit-context", focusSlug: null, pageContextSlug: "feynman-links" }), { focusSlug: null, pageContextSlug: null });
  assert.deepEqual(focus({ action: "reset-default", focusSlug: "active-recall", pageContextSlug: "feynman-links" }), { focusSlug: null, pageContextSlug: "feynman-links" }, "回到默认焦点不丢来源页与回原文入口");
  assert.deepEqual(focus({ action: "return-context", focusSlug: "active-recall", pageContextSlug: "feynman-links" }), { focusSlug: "feynman-links", pageContextSlug: "feynman-links" });
  const pagesUi = componentSource("ScreenPages");
  assert.ok(pagesUi.includes('"data-context": pageContextSlug ?? ""'), "两种上下文视图应在根节点标记来源页");
  assert.ok(pagesUi.includes("contextBar, contextHealthView"), "健康页应同时渲染来源栏与单页检查结果");
  assert.ok(pagesUi.includes("focusHealth.title ?? contextTitle") && pagesUi.includes("focusHealth.projection"), "健康页应派生当前页的逐项结果");
});

test("P10 修订对比：行级标出增删与上下文，超大数据退化为整段避免卡死", () => {
  const start = src.indexOf("      function diffLines(previous, next) {");
  const end = src.indexOf("\n      const pages = data.pages", start);
  assert.ok(start > 0 && end > start, "ScreenPages 内应有 diffLines");
  const diffLines = new Function(`${src.slice(start, end)}\nreturn diffLines;`)();
  const small = diffLines("A\nB\nC", "A\nX\nC");
  assert.deepEqual(small.filter((row) => row.kind === " ").map((row) => row.text), ["A", "C"]);
  assert.deepEqual(small.filter((row) => row.kind === "-").map((row) => row.text), ["B"]);
  assert.deepEqual(small.filter((row) => row.kind === "+").map((row) => row.text), ["X"]);
  const previous = Array.from({ length: 501 }, (_, i) => `old-${i}`).join("\n");
  const next = Array.from({ length: 501 }, (_, i) => `new-${i}`).join("\n");
  const large = diffLines(previous, next);
  assert.equal(large.length, 1002);
  assert.ok(large.every((row) => row.kind === "-" || row.kind === "+"));
});

test("P10 协议边界：详情只读，关系与线索提示不写成图谱，主组件无写页面接口", () => {
  const pagesUi = componentSource("ScreenPages");
  assert.ok(pagesUi.includes('/api/continue-learning/page-detail'));
  assert.ok(!pagesUi.includes('/api/continue-learning/page-draft'));
  assert.ok(!pagesUi.includes('/api/continue-learning/page-review'));
  assert.ok(pagesUi.includes('setFocusSlug(row.slug)'));
  assert.ok(pagesUi.includes('t("仅作线索")'));
  assert.ok(pagesUi.includes('t("未加入知识图谱 · 不计入链接")'));
  assert.ok(!/clp-legend-mark"[^>]*stroke:\s*"#/.test(pagesUi), "关系图颜色应走主题变量");
  assert.ok(pagesUi.includes("info.ideas") && !pagesUi.includes("Array.isArray(data.ideas)"), "详情线索应消费 /page-detail 的派生结果");
  assert.ok(pagesUi.includes("idea.matchedPhrases") && pagesUi.includes("idea.matchedKeywords"), "线索展示优先用合并后的可读短语，旧载荷仍可回退原始命中词");
  assert.ok(pagesUi.includes("clpRevisionChain(currentRow, storedRevisions)"));
  assert.ok(pagesUi.includes("clp-rev-oldbody"));
  assert.ok(pagesUi.includes('t("从修订 {0} 到修订 {1} 的变化"'));
  assert.ok(pagesUi.includes("clpEscAction({ expanded, tab, focusSlug, pageContextSlug })"));
  assert.ok(pagesUi.includes('clpFocusTransition({ action, focusSlug, pageContextSlug })'));
  assert.ok(pagesUi.includes('applyFocusTransition("reset-default")'), "关系图重置按钮必须走保留上下文的焦点迁移");
  assert.ok(pagesUi.includes('applyFocusTransition("return-context")'), "回到来源页焦点不得清上下文");
  assert.ok(pagesUi.includes('t("返回《{0}》详情", [clpShortTitle(contextTitle)])') && pagesUi.includes('onClick: () => jumpPage(pageContextSlug)'), "关系图上下文栏应可直接返回来源页详情");
  assert.ok(pagesUi.includes('contextHealthKnown = contextHealthReady && Object.prototype.hasOwnProperty.call(contextInfo, "health")'), "旧宿主缺少 health 字段不能冒充草稿");
  assert.ok(pagesUi.includes('!contextHealthKnown') && pagesUi.includes('t("当前宿主版本暂不提供单页健康检查；下面仍保留全库健康概览。")'));
  assert.ok(pagesUi.includes("clpTabTransition({ key, expanded, pageContextSlug, focusSlug })"));
  assert.ok(pagesUi.includes("drawnNeighbors.length") && !pagesUi.includes("[focusNode.title ?? focusNode.slug, neighborRows.length]"));
  assert.ok(!pagesUi.includes("firstPublishedAt"), "不能用草稿快照时间冒充首次发布时间");
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(host.includes('const published = store.publishedPages.get(page.id);'), "摘要必须从完整页面取正文，不能用 listPages 的轻量预览行");
  assert.ok(host.includes('summary: plainTextExcerpt(published?.body ?? "", 92)'));
  assert.ok(host.includes('draftSummary: draft ? plainTextExcerpt(draft.body ?? "", 92) : null'));
  assert.ok(host.includes('store.draftPages.get(page.id)?.body ?? ""'), "纯草稿摘要也必须从完整草稿取正文");
  assert.ok(host.includes("context: outgoingContexts[link.slug] ?? \"\""));
  assert.ok(host.includes("ideas: relatedIdeasForPage(shown"));
  const imports = src.match(/import[^;]+from[^;]+;/g) ?? [];
  assert.equal(imports.length, 0, "client.js 应保持无打包器可直接加载的单文件脚本形态");
});

test("P10 宿主集成：/page-detail 真实返回摘要、已发布关系上下文和最近100条 open 想法里的保守线索", async () => {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
      return nextResolve(specifier, context);
    },
  });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-p10-host-"));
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
    // 注入单调时钟：极快连续写入不能被同一毫秒的幂等键误判为重复事件。
    let clock = Date.parse("2026-12-28T00:00:00Z");
    const seed = await openStore(stateDir, { fsync: false, now: () => new Date(clock += 1000) });
    seed.artifactsDir = learning;
    seed.config = { ...seed.config, project: { ...seed.config.project, artifactsDir: learning } };
    seed.saveConfig();
    const target = draftPage(seed, { title: "间隔调度：把复习放在遗忘之前", slug: "spaced-scheduling", body: "主动回忆比反复重读更有效。" });
    reviewPage(seed, { id: target.id, action: "publish", confirm: true });
    const other = draftPage(seed, { title: "主动回忆与检索练习", slug: "active-recall", body: "先合上书，试着把它从记忆里取出来。提到 [[spaced-scheduling]]。" });
    reviewPage(seed, { id: other.id, action: "publish", confirm: true });
    draftPage(seed, { id: target.id, title: "间隔调度：把复习放在遗忘之前", slug: "spaced-scheduling", body: "主动回忆比反复重读更有效。更新版草稿。" });
    assert.ok(seed.draftPages.get(target.id)?.body.includes("更新版草稿"), "seed 写入新草稿");
    draftPage(seed, { title: "先回想，再翻书", slug: "recall-first", body: "# 先回想，再翻书\n\n**正文预览**在全新草稿里也不能丢。" });
    addIdea(seed, { project: "demo-project", title: "间隔调度与主动回忆", body: "按遗忘之前的节奏安排。" });
    const unrelated = addIdea(seed, { project: "demo-project", title: "周末去爬山", body: "带好水和防晒用品。" });
    const done = addIdea(seed, { project: "demo-project", title: "间隔调度与主动回忆", body: "已经整理的一条。" });
    updateIdea(seed, { id: done.id, status: "done" });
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
    const detailRoute = routes.get("/api/continue-learning/page-detail");
    const stateRoute = routes.get("/api/continue-learning/state");
    const state = (await (await stateRoute({ json: async () => ({ cwd: wcwd }) })).json()).value;
    assert.ok(Array.isArray(state.pages), "状态应返回页面预览行");
    const rows = new Map(state.pages.map((page) => [page.slug, page]));
    const updatedRow = rows.get("spaced-scheduling");
    assert.match(updatedRow.summary, /主动回忆比反复重读更有效/, "已发布页摘要应从完整正文派生，listPages 预览对象没有 body");
    assert.match(updatedRow.draftSummary, /更新版草稿/, "已发布页的新草稿摘要应从草稿正文派生");
    assert.ok(!updatedRow.summary.includes("**") && !updatedRow.draftSummary.includes("**"), "摘要应是去掉 Markdown 标记的纯文本");
    const freshRow = rows.get("recall-first");
    assert.equal(freshRow.draft, true);
    assert.match(freshRow.draftSummary, /正文预览.*全新草稿里也不能丢/, "纯草稿摘要同样不能因为 listPages 不带 body 而变空");
    assert.equal(freshRow.summary, freshRow.draftSummary, "纯草稿的轻量摘要与草稿摘要同源");
    for (const row of state.pages) {
      const shown = row.draft === true ? row.draftSummary : row.summary;
      assert.ok(shown && shown.trim(), `${row.slug} 的卡片摘要不应为空`);
    }
    const detail = (await (await detailRoute({ json: async () => ({ cwd: wcwd, slug: "spaced-scheduling" }) })).json()).value;
    assert.ok(detail.page.body.includes("主动回忆"));
    assert.ok(detail.summary.includes("主动回忆") && !detail.summary.includes("**"));
    assert.equal(detail.page.links.length, 0);
    assert.equal(detail.page.backlinks.length, 1);
    assert.ok(detail.page.backlinks[0].context.includes("主动回忆与检索练习") || detail.page.backlinks[0].context.includes("先合上书"), "被应用页的提要及时给出来源页上下文");
    assert.deepEqual(detail.ideas.map((idea) => idea.title), ["间隔调度与主动回忆"]);
    assert.ok(detail.ideas[0].matchedKeywords.includes("间隔") && detail.ideas[0].matchedKeywords.includes("主动"));
    assert.ok(detail.ideas[0].matchedPhrases.includes("间隔调度") && detail.ideas[0].matchedPhrases.includes("主动回忆"));
    assert.equal(detail.ideas.some((idea) => idea.id === unrelated.id || idea.id === done.id), false);
    assert.ok(detail.ideas[0].project, "返回的是想法浅拷贝，保留原字段但不回写匹配词到原状态");
    const draftDetail = (await (await detailRoute({ json: async () => ({ cwd: wcwd, slug: "spaced-scheduling", view: "draft" }) })).json()).value;
    assert.ok(draftDetail.page.body.includes("更新版草稿"), `draft view got: ${JSON.stringify(draftDetail.page.body)}`);
    assert.ok(draftDetail.summary.includes("更新版草稿"), "摘要跟随当前显示版本");
    assert.ok(draftDetail.page.backlinks[0].context.includes("先合上书"), "草稿预览不污染已发布正文的反向上下文");
    assert.ok(draftDetail.ideas.some((idea) => idea.title === "间隔调度与主动回忆"));
    assert.ok(Array.isArray(draftDetail.revisions) && draftDetail.revisions.length >= 1);
    const targetHealth = pageHealthForPage(seed, target.id);
    assert.deepEqual(detail.health, targetHealth, "/page-detail 的健康上下文必须与只读领域派生一致");
    assert.equal(detail.health.published, true);
    assert.equal(detail.health.slug, "spaced-scheduling");
    assert.equal(detail.health.orphan, false, "被另一篇已发布页显式引用，不是孤儿页");
    assert.deepEqual(detail.health.brokenLinks, []);
    assert.equal(detail.health.counts.outgoing, 0);
    assert.equal(detail.health.counts.incoming, 1, "只数其他页，同一页多次引用只计一次");
    assert.equal(detail.health.counts.cards, 0);
    assert.equal(detail.health.counts.hasDraft, true, "已发布页存在新版草稿时只提示草稿，不污染健康判定");
    assert.equal(detail.health.problemCount, (detail.health.stale ? 1 : 0) + (["missing", "outdated"].includes(detail.health.projection.state) ? 1 : 0));
    const laterHealth = pageHealthForPage(seed, "spaced-scheduling", { staleDays: 30, now: new Date("2027-03-01T00:00:00Z") });
    assert.equal(laterHealth.stale, true);
    assert.ok(laterHealth.problemCount >= 1);
    assert.equal(pageHealthForPage({ ...seed, artifactsDir: null }, target.id).projection.state, "disabled");
    assert.equal(pageHealthForPage(seed, "missing-slug"), null);
    const freshDetail = (await (await detailRoute({ json: async () => ({ cwd: wcwd, slug: "recall-first" }) })).json()).value;
    assert.deepEqual(freshDetail.health, { published: false, id: freshRow.id, slug: "recall-first", title: freshRow.title });
    assert.equal(pageHealthForPage(seed, freshRow.id), null, "未发布草稿不属于已发布健康范围");
  } finally {
    if (previousGlobal === undefined) delete process.env.CONTINUE_LEARNING_GLOBAL_DIR;
    else process.env.CONTINUE_LEARNING_GLOBAL_DIR = previousGlobal;
    if (previousState === undefined) delete process.env.CONTINUE_LEARNING_STATE_DIR;
    else process.env.CONTINUE_LEARNING_STATE_DIR = previousState;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
