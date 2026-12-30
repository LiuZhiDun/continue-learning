import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// D07/D18 面板接线回归：直接执行真实 client.js 里的 ScreenPages，不用正则猜它有没有用上全量字段。
const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

function sliceFunction(name, next) {
  const start = src.indexOf(`    function ${name}(`);
  const end = src.indexOf(`    function ${next}(`, start + 1);
  assert.ok(start > 0 && end > start, `client.js 缺少 ${name} 的完整实现（边界 ${next}）`);
  return src.slice(start, end);
}

function sliceNestedFunction(name, endMarker) {
  const start = src.indexOf(`        function ${name}(`);
  const end = src.indexOf(endMarker, start + 1);
  assert.ok(start > 0 && end > start, `client.js 缺少 ${name} 的完整实现`);
  return src.slice(start, end);
}

const t = (key, vars) => {
  let text = key;
  if (Array.isArray(vars)) vars.forEach((value, index) => { text = text.split(`{${index}}`).join(String(value)); });
  return text;
};
const { countOr, previewSubset } = new Function("t", [
  sliceFunction("countOr", "previewSubset"),
  sliceFunction("previewSubset", "newCardHelp"),
  "return { countOr, previewSubset };",
].join("\n"))(t);
const pageTreeOf = new Function(`${sliceFunction("pageTreeOf", "ScreenPages")}\nreturn pageTreeOf;`)();
const newCardCounts = new Function(`${sliceFunction("newCardCounts", "countOr")}\nreturn newCardCounts;`)();
const rulesStart = src.indexOf("    const SETTING_NUMBER_RULES = Object.freeze({");
const rulesEnd = src.indexOf("    const settingRange =", rulesStart);
assert.ok(rulesStart > 0 && rulesEnd > rulesStart, "待复习页的日界回退值必须复用设置数字规则");
const SETTING_NUMBER_RULES = new Function(`${src.slice(rulesStart, rulesEnd)}\nreturn SETTING_NUMBER_RULES;`)();

const Card = function Card() {};
const Hero = function Hero() {};
const Btn = function Btn() {};
const HBars = function HBars() {};
const Chip = function Chip() {};
const Kicker = function Kicker() {};
const Ring = function Ring() {};
const Spark = function Spark() {};
const ExpandableFlatRow = function ExpandableFlatRow() {};
const ExpandableListRow = function ExpandableListRow() {};
const StackBar = function StackBar() {};
const TodayProgress = function TodayProgress() {};
const TodayFlowGuide = function TodayFlowGuide() {};
const Icon = function Icon() {};
const MdBody = function MdBody() {};
const clpGlyph = (title) => Array.from(String(title ?? "").trim())[0] ?? "知";
const clpShortTitle = (title) => String(title ?? "").trim().split(/[：:]/)[0] || String(title ?? "");
const clpShortTime = (value) => String(value ?? "");
const clpPreviewText = (title, summary) => {
  const heading = String(title ?? "").trim();
  const text = String(summary ?? "").trim();
  return heading && text.startsWith(heading) ? text.slice(heading.length).trim() : text;
};
const clpEdge = () => ({ x: 0, y: 0 });
const { CLP_SLOTS, CLP_CENTER, CLP_STAGE } = new Function(`${src.slice(src.indexOf("    const CLP_SLOTS = {"), src.indexOf("    function clpGlyph", src.indexOf("    const CLP_SLOTS = {")))}\nreturn { CLP_SLOTS, CLP_CENTER, CLP_STAGE };`)();

const createScreenToday = new Function(
  "t", "countOr", "previewSubset", "newCardCounts", "newCardHelp", "newCardLedger", "h",
  "Ring", "ExpandableFlatRow", "Chip", "Card", "Btn", "Spark", "TodayProgress", "TodayFlowGuide",
  "loc", "RATING_TEXT_4",
  `${sliceNestedFunction("ScreenToday", "\n    // 「能力」屏")}\nreturn ScreenToday;`,
);
const newCardHelp = () => "今日可学与待学的口径说明";
const newCardLedger = () => null;
const ScreenToday = createScreenToday(t, countOr, previewSubset, newCardCounts, newCardHelp, newCardLedger, h,
  Ring, ExpandableFlatRow, Chip, Card, Btn, Spark, TodayProgress, TodayFlowGuide,
  () => "zh-CN", ["没想起来", "没想起来", "有点卡", "想起来了", "太熟了", "太熟了"]);

const createScreenReview = new Function(
  "t", "countOr", "previewSubset", "h", "useState", "relDueDay", "formatDueTime",
  "TIER_LABEL", "StackBar", "Hero", "Btn", "Card", "Chip", "Kicker", "ExpandableListRow",
  "SETTING_NUMBER_RULES",
  `${sliceNestedFunction("ScreenReview", "\n        function ScreenFinish")}\nreturn ScreenReview;`,
);

function mountReview(data) {
  let states = [];
  let stateAt = 0;
  const useState = (initial) => {
    const at = stateAt++;
    if (!(at in states)) states[at] = typeof initial === "function" ? initial() : initial;
    return [states[at], (next) => { states[at] = typeof next === "function" ? next(states[at]) : next; }];
  };
  const ScreenReview = createScreenReview(t, countOr, previewSubset, h, useState,
    () => "今天", () => "", { self: "自评", "external-verified": "已核验" },
    StackBar, Hero, Btn, Card, Chip, Kicker, ExpandableListRow, SETTING_NUMBER_RULES);
  return () => { stateAt = 0; return ScreenReview({ data, onCopy: () => {}, onFill: () => {}, go: () => {} }); };
}

const createScreenIdeas = new Function(
  "t", "IDEA_COLUMNS", "countOr", "previewSubset", "h", "useState", "Hero", "Btn", "Card", "StackBar",
  `${sliceFunction("ScreenIdeas", "escapeHtml")}\nreturn ScreenIdeas;`,
);
const IDEA_COLUMNS = [["open", "待验证"], ["verified", "已证实"], ["refuted", "已证伪"], ["done", "已归档"]];

const createScreenPages = new Function(
  "t", "countOr", "previewSubset", "pageTreeOf", "h", "useState", "useRef", "useEffect",
  "Card", "Hero", "Btn", "HBars", "Chip", "Kicker", "TYPE_LABEL", "Icon", "MdBody", "React",
  "clpGlyph", "clpShortTitle", "clpShortTime", "clpPreviewText", "clpEdge", "clpTabTransition",
  "CLP_SLOTS", "CLP_CENTER", "CLP_STAGE",
  "latestDraftForUi", "workspaceDirForUi", "readSession", "fmtTime", "relDay",
  `${sliceFunction("ScreenPages", "ScreenErrors")}\nreturn ScreenPages;`,
);

function h(type, props, ...children) {
  return { type, props: props ?? {}, children: children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false) };
}

function mount(data) {
  let states = [];
  let refs = [];
  let stateAt = 0;
  let refAt = 0;
  const useState = (initial) => {
    const at = stateAt++;
    if (!(at in states)) states[at] = typeof initial === "function" ? initial() : initial;
    return [states[at], (next) => { states[at] = typeof next === "function" ? next(states[at]) : next; }];
  };
  const useRef = (initial) => {
    const at = refAt++;
    if (!(at in refs)) refs[at] = { current: initial };
    return refs[at];
  };
  const useEffect = () => {};
  const ScreenPages = createScreenPages(t, countOr, previewSubset, pageTreeOf, h, useState, useRef, useEffect,
    Card, Hero, Btn, HBars, Chip, Kicker,
    { concept: "概念", procedure: "步骤", reference: "参考", project: "项目", problem: "问题", review: "复习" },
    Icon, MdBody, { Fragment: Symbol("Fragment"), createElement: h }, clpGlyph, clpShortTitle, clpShortTime, clpPreviewText, clpEdge,
    (input) => ({ pageContextSlug: input.expanded ?? input.pageContextSlug ?? null, focusSlug: null }),
    CLP_SLOTS, CLP_CENTER, CLP_STAGE,
    () => null, () => "", () => ({}), () => "", () => "");
  const render = () => {
    stateAt = 0;
    refAt = 0;
    return ScreenPages({ data, onCopy: () => {}, onReload: () => {}, onToast: () => {} });
  };
  return { render };
}

function walk(node, visit) {
  if (Array.isArray(node)) { node.forEach((child) => walk(child, visit)); return; }
  if (!node || typeof node !== "object") return;
  visit(node);
  walk(node.children, visit);
}

function nodesOfType(tree, type) {
  const out = [];
  walk(tree, (node) => { if (node.type === type) out.push(node); });
  return out;
}

function textOf(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return node && typeof node === "object" ? textOf(node.children) : "";
}

function openTab(renderer, label) {
  const tree = renderer.render();
  const tabs = nodesOfType(tree, "button").filter((node) => node.props.role === "tab");
  const target = tabs.find((node) => textOf(node) === label || textOf(node).startsWith(label));
  assert.ok(target, `找不到页签：${label}`);
  target.props.onClick();
  return renderer.render();
}

function heroStats(tree) {
  const summary = nodesOfType(tree, "div").find((node) => node.props.className === "clp-summary");
  assert.ok(summary, "知识库屏缺少全量概览统计条");
  const stats = {};
  for (const item of summary.children.filter((node) => node?.props?.className === "clp-sum-item")) {
    const spans = item.children.filter((node) => node?.type === "span");
    const label = textOf(spans[0]);
    const value = spans[1]?.children?.find((child) => typeof child === "number" || typeof child === "string");
    assert.ok(label && value !== undefined, "概览统计项应同时渲染标签与数值");
    stats[label] = Number(value);
  }
  const eyebrow = nodesOfType(tree, "div").find((node) => node.props.className === "clp-eyebrow");
  assert.ok(eyebrow, "知识库屏缺少顶部 eyebrow");
  return { stats, kicker: textOf(eyebrow) };
}

// 与 /state 的新契约一致：行是预览（20 已发布 + 19 纯草稿，已发布页的新修订只带 hasDraft 不另占行），
// 统计/健康用全量字段，健康各列表只返回预览子集。drafts 是新口径的全量待审数，不是 20 条预览的长度。
function fullState() {
  const published = Array.from({ length: 20 }, (_, index) => ({
    id: `published-${index}`, slug: `published-${index}`, title: `已发布页 ${index}`, kind: "concept",
    draft: false, hasDraft: index === 0, revisions: [],
  }));
  const drafts = Array.from({ length: 19 }, (_, index) => ({
    id: `draft-${index}`, slug: `draft-${index}`, title: `纯草稿 ${index}`, kind: "concept",
    draft: true, hasDraft: false, revisions: [],
  }));
  const graphNodes = Array.from({ length: 23 }, (_, index) => ({
    slug: index < 20 ? `published-${index}` : `draft-only-${index}`, title: `节点 ${index}`, kind: "concept", backlinks: 0,
  }));
  return {
    pages: [...published, ...drafts],
    pagesTotal: 23,
    drafts: 23,
    pageCounts: { published: 23, drafts: 23, draftsOnPublished: 3, draftOnly: 20, total: 43 },
    graphStats: { pages: 23, links: 7, isolated: 4, unresolved: 2, nodes: graphNodes, edges: [], hubs: [] },
    health: {
      totals: {
        orphanPages: 22, brokenLinks: 0, stalePages: 0, orphanCards: 3, drafts: 23,
        projectionMissing: 6, projectionOutdated: 0, projectionStale: 0, projectionRootMissing: 4,
        problems: 35,
      },
      orphanPages: [0, 1, 2].map((index) => ({ slug: `orphan-${index}`, title: `孤儿页 ${index}` })),
      brokenLinks: [], stalePages: [],
      projection: {
        missing: Array.from({ length: 5 }, (_, index) => ({ path: `missing-${index}.md` })),
        outdated: [], stale: [], rootMissing: ["index.md", "log.md", "graph.md", ".cards"],
      },
      listed: { orphanPages: 3, brokenLinks: 0, stalePages: 0, projectionMissing: 5, projectionOutdated: 0, projectionStale: 0 },
    },
  };
}

test("D07/D18 面板：知识库统计与健康提醒用全量权威值，不从预览行或七项求和反推", () => {
  const renderer = mount(fullState());
  const tree = renderer.render();
  const { stats, kicker } = heroStats(tree);
  assert.equal(kicker, "KNOWLEDGE · 知识库", "保留知识库的页面语义标识");
  assert.equal(stats["已发布"], 23, "已发布统计用 pagesTotal（不是可见已发布行数 20）");
  assert.equal(stats["待审草稿"], 23, "待审草稿用全量 drafts，不能只数带 hasDraft 的可见行或纯草稿预览 19");
  assert.equal(stats["知识链接"], 7);
  assert.equal(stats["健康提醒"], 35, "健康提醒优先取 totals.problems，包含根脚手架缺失 4 项；不是 7 项旧和 31，也不是可见列表条数");

  const pagesText = textOf(tree);
  assert.ok(pagesText.includes("仅显示 39 / 共 43 页"), "页面预览应按 43 个知识库存量（23 已发布 + 20 纯草稿）标注子集");
  assert.ok(pagesText.includes("23 篇草稿"), "待审草稿区的总数徽标用全量 23，而不是只数可见的 19 条纯草稿或 2 篇带草稿的已发布页");
});

test("D07/D18 面板：图谱/健康明确作用域与截断条数；健康条图用全量分布", () => {
  const renderer = mount(fullState());
  renderer.render();
  const graphText = textOf(openTab(renderer, "关系图"));
  assert.ok(graphText.includes("只画已发布页 · 草稿、建议、未解析链接不入图"), "关系图说明来源与范围（仅已发布）");
  assert.ok(!graphText.includes("仅显示 23 / 共 23 页"), "全量节点齐时不应误报截断");
  for (const expected of ["23 篇已发布", "7 条知识链接", "4 个孤页", "2 条未解析", "35 项健康提醒"]) assert.ok(graphText.includes(expected), `关系页全量摘要缺少「${expected}」`);

  const healthTree = openTab(renderer, "健康");
  const healthText = textOf(healthTree);
  assert.ok(healthText.includes("只统计当前项目的已发布页，不含待审草稿；「草稿」单列供参考，不计入健康提醒。"), "健康页说明只审已发布页且草稿单列");
  assert.ok(healthText.includes("健康提醒按问题项累计，同一页可能跨多类重复计入，所以不是页数。"), "健康提醒不称作页数");
  const rows = nodesOfType(healthTree, "div").filter((node) => typeof node.props.className === "string" && node.props.className.startsWith("clp-hbar-row"));
  assert.ok(rows.length > 0, "健康页缺少全量分布条图");
  const barMap = Object.fromEntries(rows.map((row) => {
    const label = textOf(row.children.find((node) => node?.type === "span"));
    const count = textOf(row.children.find((node) => node?.type === "b"));
    return [label, Number(count)];
  }));
  assert.equal(barMap["孤儿页"], 22, "条图用 totals.orphanPages（不是预览 3 条）");
  assert.equal(barMap["草稿"], 23, "草稿单列供参考");
  assert.equal(barMap["投影缺失"], 6, "条图用 totals.projectionMissing（不是预览 5 条）");
  assert.ok(healthText.includes("仅显示 3 / 共 22 项"), "孤儿页清单只列 3 条时说明全量 22 项");
  assert.ok(healthText.includes("仅显示 5 / 共 6 项"), "投影缺失清单只列 5 条时说明全量 6 项");
  assert.ok(healthText.includes("根脚手架缺失：index.md · log.md · graph.md · .cards"), "四类根脚手架缺失应逐项可核对");
  assert.ok(healthText.includes("共有 35 项需要留意"), "健康页提醒汇总仍是同一全量问题项数，包含根脚手架缺失");
});

test("D07/D18 面板：图谱节点被截断时显示仅显示 N / 共 M 页", () => {
  const data = fullState();
  data.graphStats.nodes = data.graphStats.nodes.slice(0, 20);
  const renderer = mount(data);
  const graphText = textOf(openTab(renderer, "关系图"));
  assert.ok(graphText.includes("仅显示 20 / 共 23 页"), "关系图节点 < 全量时须显示截断提示");
});

test("D07/D18 面板：旧宿主缺全量字段时安全回退，不出现 NaN 或空白统计", () => {
  const legacy = {
    pages: [
      { slug: "a", title: "甲", kind: "concept", draft: false, revisions: [] },
      { slug: "b", title: "乙", kind: "concept", draft: false, revisions: [] },
      { slug: "c", title: "丙（草稿）", kind: "concept", draft: true, revisions: [] },
    ],
    drafts: 1,
    graphStats: { pages: 3, links: 0, isolated: 3, unresolved: 0, nodes: [], edges: [] },
    health: {
      totals: { orphanPages: 2, brokenLinks: 0, stalePages: 0, orphanCards: 0, drafts: 1, projectionMissing: 0, projectionOutdated: 0, projectionStale: 0, projectionRootMissing: 1 },
      orphanPages: [{ slug: "a", title: "甲" }, { slug: "b", title: "乙" }],
      projection: { rootMissing: ["index.md"], missing: [], outdated: [], stale: [] },
    },
  };
  const { stats } = heroStats(mount(legacy).render());
  assert.equal(stats["已发布"], 2, "缺 pagesTotal 时回退可见已发布行数");
  assert.equal(stats["待审草稿"], 1, "缺 pageCounts 时回退 data.drafts/可见纯草稿");
  assert.equal(stats["健康提醒"], 3, "缺 totals.problems 时回退八类求和（含根脚手架缺失），不是漏项旧和 2");
  for (const value of Object.values(stats)) assert.ok(!Number.isNaN(value) && value !== undefined, "回退值不得为 NaN/undefined");
});

test("D07 公共展示：仅合法非负整数可采用，子集提示只在真正截断时出现且单位正确", () => {
  assert.equal(countOr(23, 20), 23);
  assert.equal(countOr(0, 20), 0, "0 是合法全量值，不能被当作缺字段");
  for (const bad of [undefined, null, "23", -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(countOr(bad, 20), 20, `非法全量值 ${String(bad)} 应回退旧口径`);
  }
  assert.equal(previewSubset(20, 23, "pages"), "仅显示 20 / 共 23 页");
  assert.equal(previewSubset(20, 23, "cards"), "仅显示 20 / 共 23 张");
  assert.equal(previewSubset(20, 23, "ideas"), "仅显示 20 / 共 23 条");
  assert.equal(previewSubset(3, 22, "issues"), "仅显示 3 / 共 22 项");
  assert.equal(previewSubset(23, 23, "pages"), "");
  assert.equal(previewSubset(24, 23, "pages"), "");
});

test("D07 今日屏：旧卡/新内容/今日已过用 queue 与 today 全量数，降级时回退预览行", () => {
  const data = {
    todayPlan: { newLearnable: 13, planned: 8, minutes: 20, streak: { current: 4 } },
    queue: {
      due: { total: 25, overdue: 1 }, newLearnable: 13, newAvailable: 17,
      cards: [
        { cardId: "due-1", state: "review", front: "旧卡一", due: "2026-12-24T01:00:00Z" },
        { cardId: "due-2", state: "relearning", front: "旧卡二", due: "2026-12-24T01:00:00Z" },
        { cardId: "new-1", state: "new", front: "新卡一" },
      ],
    },
    today: {
      cardCount: 12, reviews: 14,
      cards: [{ cardId: "done-1", state: "review", front: "今天已过一", rating: 4 }],
    },
    weekly: { days: [], totals: {} },
  };
  const props = { data, onCopy: () => {}, onFill: () => {}, onChat: () => {}, go: () => {} };
  const text = textOf(ScreenToday(props));
  assert.ok(text.includes("旧卡复习 · 25"), "旧卡复习标题用 queue.due.total=25，不是预览 2 行");
  assert.ok(text.includes("先自己答，再对照判据 · 仅显示 2 / 共 25 张"));
  assert.ok(text.includes("新内容 · 13"), "新内容标题用 queue.newLearnable=13，不是预览 1 行");
  assert.ok(text.includes("先学再回忆：先一起弄明白，再自己回想 · 仅显示 1 / 共 13 张"));
  assert.ok(text.includes("今天已回忆 · 12 张"), "今日已过用 today.cardCount=12，不是预览 1 行");
  assert.ok(text.includes("点一行看完整内容 · 仅显示 1 / 共 12 张"));

  const legacy = {
    todayPlan: null, weekly: { days: [] },
    queue: { due: { total: 1, overdue: 0 }, cards: [{ state: "review", front: "旧卡" }, { state: "new", front: "新卡" }] },
    today: { reviews: 1, cards: [{ state: "review", front: "已完成" }] },
  };
  const legacyText = textOf(ScreenToday({ ...props, data: legacy }));
  assert.ok(legacyText.includes("旧卡复习 · 1") && legacyText.includes("新内容 · 1"));
  assert.ok(legacyText.includes("今天已回忆 · 1 张"));
  assert.ok(!legacyText.includes("仅显示"), "旧宿主缺全量字段时回退预览行，不误报截断");
});

test("D07 待复习屏：阶段计数用 stages.counts 全量，阶段/按时间两视图都标注子集", () => {
  const row = (cardId, state) => ({ cardId, state, front: cardId, due: "2026-12-24T01:00:00Z", criteriaTotal: 0, sourceTier: "self" });
  const data = {
    now: "2026-12-24T04:00:00Z", config: { dayStartHour: 4 },
    queue: { due: { total: 37, overdue: 4 } },
    future7: [{ date: "2026-12-24", count: 5 }, { date: "2026-12-25", count: 2 }],
    stages: {
      counts: { learning: 12, review: 37, scheduled: 8 },
      learning: [row("learn-1", "learning"), row("learn-2", "learning")],
      review: [row("due-1", "review"), row("due-2", "review"), row("due-3", "review")],
      scheduled: [row("later-1", "scheduled")],
    },
  };
  const render = mountReview(data);
  let tree = render();
  let text = textOf(tree);
  assert.ok(text.includes("学习中 · 12") && text.includes("仅显示 2 / 共 12 张"));
  assert.ok(text.includes("待复习 · 37") && text.includes("仅显示 3 / 共 37 张"));
  assert.ok(text.includes("已排期 · 8") && text.includes("仅显示 1 / 共 8 张"));
  assert.ok(!text.includes("· 2仅显示") && !text.includes("· 3仅显示") && !text.includes("· 1仅显示"), "标题不能再用预览行长度");

  const byDue = nodesOfType(tree, "button").find((node) => textOf(node) === "按时间");
  assert.ok(byDue, "缺少按时间视图按钮");
  byDue.props.onClick();
  text = textOf(render());
  assert.ok(text.includes("按时间 · 57"), "按时间标题用三阶段全量之和 57");
  assert.ok(text.includes("仅显示 6 / 共 57 张"), "六条预览之外还有归档余量，必须提示子集");

  const legacy = {
    now: data.now, future7: [],
    queue: { due: { total: 6, overdue: 0 } },
    stages: { learning: data.stages.learning, review: data.stages.review, scheduled: data.stages.scheduled },
  };
  const legacyText = textOf(mountReview(legacy)());
  assert.ok(legacyText.includes("学习中 · 2") && legacyText.includes("待复习 · 3") && legacyText.includes("已排期 · 1"));
  assert.ok(!legacyText.includes("仅显示"), "旧宿主缺 stages.counts 时回退预览行，不误报截断");
});

test("D07 想法屏：Hero/列/泳道用 ideaCounts 与 ideasTotal 全量，空泳道只要有余量仍显示子集提示", () => {
  const ideas = [
    { id: "i1", status: "open", title: "开放一" }, { id: "i2", status: "open", title: "开放二" },
    { id: "i3", status: "verified", title: "已证实一" },
    { id: "i4", status: "done", title: "已归档一" },
  ];
  const createIdeas = (data) => {
    let states = [];
    let stateAt = 0;
    const useState = (initial) => {
      const at = stateAt++;
      if (!(at in states)) states[at] = typeof initial === "function" ? initial() : initial;
      return [states[at], (next) => { states[at] = typeof next === "function" ? next(states[at]) : next; }];
    };
    const ScreenIdeas = createScreenIdeas(t, IDEA_COLUMNS, countOr, previewSubset, h, useState, Hero, Btn, Card, StackBar);
    return () => { stateAt = 0; return ScreenIdeas({ data, onCopy: () => {}, onFill: () => {}, onReload: () => {}, onToast: () => {} }); };
  };
  const tree = createIdeas({ ideas, ideaCounts: { open: 12, verified: 8, refuted: 3, done: 5 }, ideasTotal: 28 })();
  const hero = nodesOfType(tree, Hero)[0];
  assert.ok(hero, "想法屏缺少 Hero");
  assert.equal(hero.props.kicker, "12 条待验证 · 共 28 条 · 仅显示 4 / 共 28 条");
  assert.deepEqual(Object.fromEntries(hero.props.stats), { 待验证: 12, 已证实: 8, 已证伪: 3, 已归档: 5 });
  const lanes = Object.fromEntries(nodesOfType(tree, "section").filter((node) => node.props.className?.includes("cl-lane")).map((node) => [textOf(node), node]));
  const laneText = (label) => Object.entries(lanes).find(([text]) => text.startsWith(label))?.[0] ?? "";
  assert.ok(laneText("待验证12").includes("仅显示 2 / 共 12 条"));
  assert.ok(laneText("已证实8").includes("仅显示 1 / 共 8 条"));
  assert.ok(laneText("已证伪3").includes("仅显示 0 / 共 3 条"), "某态没有预览行但仍有全量 N 时，也应显示计数与子集提示");
  assert.ok(laneText("已归档5").includes("仅显示 1 / 共 5 条"));

  const legacyTree = createIdeas({ ideas: [{ id: "a", status: "open", title: "甲" }, { id: "b", status: "done", title: "乙" }] })();
  const legacyHero = nodesOfType(legacyTree, Hero)[0];
  assert.equal(legacyHero.props.kicker, "1 条待验证 · 共 2 条", "旧宿主回退可见状态分布，不报截断");
  assert.ok(!textOf(legacyTree).includes("仅显示"));
});
