import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

function t(key, vars) {
  if (!vars) return key;
  return key.replace(/\{(\d+)\}/g, (_, index) => String(vars[Number(index)] ?? ""));
}

const h = (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat().filter((child) => child !== null && child !== undefined && child !== false) });

function textOf(node) {
  if (node === null || node === undefined || node === false || node === true) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).filter(Boolean).join(" ");
  if (!node.type) return "";
  return node.children.map(textOf).filter(Boolean).join(" ");
}

function findAll(node, predicate, found = []) {
  if (!node || typeof node !== "object") return found;
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, found);
    return found;
  }
  if (predicate(node)) found.push(node);
  if (Array.isArray(node.children)) {
    for (const child of node.children) findAll(child, predicate, found);
  }
  return found;
}

const startHelpers = client.slice(client.indexOf("    function safeDisplayLabel("), client.indexOf("    function ScreenStart("));
const goalHelpers = new Function("h", "t", `${startHelpers}\nreturn { safeDisplayLabel, goalWeekOf, goalRecallSummary, GoalWeekActivity };`)(h, t);

const reviewStart = client.indexOf("        function ScreenReview(");
const reviewEnd = client.indexOf("        function ScreenFinish(", reviewStart);
assert.ok(reviewStart > 0 && reviewEnd > reviewStart, "应能定位 ScreenReview 组件源码用于隔离渲染回归");
const makeScreenReview = new Function(
  "h", "t", "countOr", "relDueDay", "formatDueTime", "ExpandableListRow", "Chip", "TIER_LABEL", "Hero", "Btn", "Card", "StackBar", "previewSubset", "Kicker", "useState",
  `${client.slice(reviewStart, reviewEnd)}\nreturn ScreenReview;`,
);
const ScreenReview = makeScreenReview(
  h, t,
  (value, fallback) => (Number.isFinite(value) ? value : fallback),
  () => "", () => "", h, h, {}, h, h, h, h,
  (shown, total, unit) => `${shown}/${total} ${unit}`,
  ({ children }) => h("div", { className: "cl-kicker-stub" }, ...(Array.isArray(children) ? children : [children])),
  (initial) => [initial, () => {}],
);

function reviewData(future7, queueDue = { total: 5, overdue: 2 }) {
  return {
    now: "2026-12-24T10:00:00+08:00",
    config: { dayStartHour: 4 },
    queue: { due: queueDue, cards: [] },
    stages: { learning: [], review: [], scheduled: [], counts: { learning: 0, review: 1, scheduled: 0 } },
    future7,
  };
}

const week = {
  days: [
    { date: "2026-12-18", reviewed: 2, learned: 1, reviewedOnly: 1, again: 0 },
    { date: "2026-12-19", reviewed: 3, learned: 0, reviewedOnly: 3, again: 0 },
    { date: "2026-12-20", reviewed: 1, learned: 1, reviewedOnly: 0, again: 1 },
    { date: "2026-12-21", reviewed: 0, learned: 0, reviewedOnly: 0, again: 0 },
    { date: "2026-12-22", reviewed: 4, learned: 0, reviewedOnly: 4, again: 1 },
    { date: "2026-12-23", reviewed: 2, learned: 0, reviewedOnly: 2, again: 0 },
    { date: "2026-12-24", reviewed: 5, learned: 0, reviewedOnly: 5, again: 0 },
  ],
  totals: { learnedReviews: 2, reviews: 4, learnedCards: 1, cards: 5, allCards: 3, weakReviews: 2 },
};

test("D12-viz：目标卡只读真实近7天活动，张与次/学习与复习分清且不把跨天柱相加", () => {
  const other = { days: week.days.slice(0, 2), totals: { allCards: 99, learnedReviews: 99, reviews: 99 } };
  assert.equal(goalHelpers.goalWeekOf({ week }, { goal: { week: other } }), week, "目标卡优先使用 goal.week，而不是另一份状态");
  assert.equal(goalHelpers.goalWeekOf({}, { goal: { week: other } }), other, "旧 payload 缺 goal.week 时回退 todayPlan.goal.week");
  assert.equal(goalHelpers.goalWeekOf({}, {}), null);

  const summary = goalHelpers.goalRecallSummary({ doneThisWeek: 99, doneWeekReviews: 999 }, week);
  assert.deepEqual(summary, { cards: 3, events: 6, learned: 2, reviews: 4, split: true });
  const legacy = goalHelpers.goalRecallSummary({ doneThisWeek: 4, doneWeekReviews: 7 }, null);
  assert.deepEqual(legacy, { cards: 4, events: 7, learned: null, reviews: null, split: false });

  const tree = goalHelpers.GoalWeekActivity({ week, goal: {} });
  const text = textOf(tree);
  assert.match(text, /近 7 天已回忆 3 张（6 次）/, "顶部张数用整周去重卡，次数用真实回忆事件");
  assert.ok(!text.includes("17"), "不得把每天去重卡数相加当作周张数");
  assert.ok(text.includes("回忆次数（次）：学习 2 次 · 复习 4 次，两类相加为 6 次。"), "分项相加恰好等于总次数，不重复计");
  assert.ok(text.includes("柱子不能相加当近 7 天总张数"));
  const group = findAll(tree, (node) => node.props?.className === "cl-bars cl-goal-week-bars");
  assert.equal(group.length, 1);
  const bars = group[0].children;
  assert.equal(bars.length, 7);
  assert.deepEqual(bars.map((day) => textOf(day.children[2])), ["2", "3", "1", "0", "4", "2", "5"], "每柱取该日去重已回忆张数");
  assert.deepEqual(bars.map((day) => day.children[0].props.style.height), [15, 23, 8, 3, 30, 15, 38]);
  assert.equal(bars[3].children[0].props.className, "is-empty");
  assert.equal(textOf(bars[6].children[1]), "今天");
  assert.ok(bars[6].children[0].props.title.includes("今天：已回忆 5 张（去重）"));
});

test("D12-viz：目标卡首柱高度=现在该复习+今天稍后，后续柱仍按 date/count", () => {
  const tree = ScreenReview({
    data: reviewData([
      { date: "2026-12-24", count: 8, overdue: 2, dueNow: 5, dueToday: 3, laterToday: 3 },
      { date: "2026-12-25", count: 4 },
      { date: "2026-12-26", count: 0 },
      { date: "2026-12-27", count: 2 },
      { date: "2026-12-28", count: 4 },
      { date: "2026-12-29", count: 1 },
      { date: "2026-12-30", count: 3 },
    ]),
    onCopy() {}, onFill() {}, go() {},
  });
  const text = textOf(tree);
  assert.ok(text.includes("现在该复习"));
  assert.ok(text.includes("现在及今天稍后"));
  assert.ok(text.includes("首柱高度 = 现在该复习 5 张（逾期 2 张 + 今天已到点 3 张）+ 今天稍后该复习 3 张；后 6 天各柱仍按已排期张数计。"));
  const group = findAll(tree, (node) => node.props?.className === "cl-bars cl-bars-due")[0];
  assert.ok(group, "应有待复习首柱与后续柱的柱组");
  assert.equal(group.children.length, 7);
  const days = group.children;
  const bar = days[0].children[0];
  assert.equal(bar.props.className, "is-pending is-due-split");
  assert.equal(bar.props.style.height, 40, "首柱按两段之和 8 张绘到全高");
  assert.equal(bar.props.title, "现在该复习 5 张 · 今天稍后该复习 3 张");
  const later = bar.children.find((part) => part.props.className === "is-due-later");
  const now = bar.children.find((part) => part.props.className === "is-due-now");
  // 布局轴不是 DOM 顺序本身：先锁定 CSS 是自上而下的 column（不是 column-reverse），再验 DOM 顺序即视觉上→下顺序。
  const splitRule = client.match(/\.cl-bars i\.is-due-split\s*\{([^}]*)\}/);
  assert.ok(splitRule, "应有待复习首柱的分段样式");
  assert.match(splitRule[1], /display:\s*flex\b/);
  assert.match(splitRule[1], /flex-direction:\s*column\s*;/);
  assert.doesNotMatch(splitRule[1], /column-reverse/, "视觉轴必须是自上而下，不能反向");
  assert.deepEqual(bar.children.map((part) => part.props.className), ["is-due-now", "is-due-later"], "column 中先行渲染的是画面上段：实心现在在上，斜纹稍后在下");
  assert.ok(now && later && bar.children.indexOf(now) < bar.children.indexOf(later), "实心的现在在上段，暖色斜纹的今天稍后在下段");
  assert.equal(later.props.style.flexGrow, 3);
  assert.equal(now.props.style.flexGrow, 5);
  assert.ok(later.props.style.flexGrow + now.props.style.flexGrow === Number(textOf(days[0].children[2])), "分段高度合计就是首柱数字");
  assert.equal(textOf(days[0].children[1]), "今天");
  assert.equal(days[1].children[0].props.className, undefined, "后续柱不再拆现在/稍后");
  assert.equal(days[1].children[0].children.length, 0);
  assert.equal(days[1].children[0].props.style.height, 20, "第二天 4/8 张对应半高");
  assert.equal(days[1].children[0].props.title, undefined);
  assert.equal(textOf(days[1].children[1]), "明天");
  assert.equal(textOf(days[1].children[2]), "4");
  assert.equal(days[2].children[0].props.className, "is-empty");
  assert.equal(textOf(days[2].children[1]), "12-26", "第三柱仍用 date 显示月日");
  assert.equal(textOf(days[2].children[2]), "0");

  // 两段之和为准，而不是误用可能残留的原始 count。
  const inconsistent = ScreenReview({
    data: reviewData([{ date: "2026-12-24", count: 99, overdue: 1, dueNow: 2, dueToday: 1, laterToday: 1 }, { date: "2026-12-25", count: 4 }], { total: 2, overdue: 1 }),
    onCopy() {}, onFill() {}, go() {},
  });
  const g2 = findAll(inconsistent, (node) => node.props?.className === "cl-bars cl-bars-due")[0];
  assert.equal(textOf(g2.children[0].children[2]), "3", "首柱数字应为 dueNow 2 + laterToday 1");
  assert.equal(g2.children[0].children[0].props.style.height, 30, "最大柱为后续桶 4 时，首柱 3 张按 3/4 高度绘");
});

test("D12-viz：只有旧首桶 count 时仍可显示首柱，缺失的今天稍后按 0", () => {
  const tree = ScreenReview({
    data: reviewData([{ date: "2026-12-24", count: 6 }, { date: "2026-12-25", count: 2 }], { total: 6, overdue: 1 }),
    onCopy() {}, onFill() {}, go() {},
  });
  const group = findAll(tree, (node) => node.props?.className === "cl-bars cl-bars-due")[0];
  const bar = group.children[0].children[0];
  assert.equal(bar.props.className, "is-pending is-due-split");
  assert.equal(bar.props.title, "现在该复习 6 张 · 今天稍后该复习 0 张");
  assert.equal(bar.children.length, 1);
  assert.equal(bar.children[0].props.className, "is-due-now");
  assert.equal(bar.children[0].props.style.flexGrow, 6);
  assert.ok(textOf(tree).includes("首柱高度 = 现在该复习 6 张（逾期 1 张 + 今天已到点 5 张）+ 今天稍后该复习 0 张"));
});

test("D12-viz 接线：目标卡不再用混合比例条或旧近7天文案，继续指向同源活动图", () => {
  const start = client.slice(client.indexOf("    function ScreenStart("), client.indexOf("    function planTreeOf("));
  assert.ok(start.includes("const goalWeek = goalWeekOf(goal, data.todayPlan);"));
  assert.ok(start.includes("goalWeek ? h(GoalWeekActivity, { week: goalWeek, goal }) : null"));
  assert.doesNotMatch(start, /goal\.doneThisWeek\s*\/|doneWeekReviews\s*\/|const pct\b|近 7 天过了|width:\s*`?\$\{[^}]*%|width:\s*[^,]*doneThisWeek/);
  assert.doesNotMatch(client, /近 7 天过了|今天起 7 天|含逾期"/, "旧目标卡与旧柱图文案和英文词条一并移除");
});

test("t29 架构收口：单工作区面板不渲染项目选择/来源提示，空态与工作区名过滤控制字符", () => {
  assert.doesNotMatch(client, /function ProjectPicker\(|function FollowingHint\(|h\(ProjectPicker|h\(FollowingHint|__generic__|\bnextProject\b/);
  assert.ok(!client.includes('load("")'), "刷新状态不再携带空项目覆盖值");
  assert.ok(client.includes("const { state, load, onCopy } = useLearningState(sessionId, notify, currentSession.cwd);"));
  const hook = client.slice(client.indexOf("    function useLearningState("), client.indexOf("    function insertComposerText("));
  assert.match(hook, /body: JSON\.stringify\(\{\s*sessionId,\s*cwd: session\.cwd,\s*\}\)/s);
  assert.ok(!hook.includes("project") && !hook.includes("following"), "状态请求与缓存只保留会话/工作区");
  const workbench = client.slice(client.indexOf("    function Workbench("), client.indexOf("    function ToggleButton("));
  assert.ok(workbench.includes('const emptyStatusMessage = safeDisplayLabel(data?.message, "");'));
  assert.ok(workbench.includes("第一次真正用到时才会在这个工作区创建学习数据"));
  assert.ok(workbench.includes("t(emptyStatusMessage ||"));
  assert.equal(goalHelpers.safeDisplayLabel(" demo-project ", ""), "demo-project");
  assert.equal(goalHelpers.safeDisplayLabel("bad\u0000key", "—"), "—");
  assert.equal(goalHelpers.safeDisplayLabel("line\nbreak", "—"), "—");
  assert.equal(goalHelpers.safeDisplayLabel("c1\u0085control", "—"), "—");
  assert.equal(goalHelpers.safeDisplayLabel(null, "—"), "—");
});
