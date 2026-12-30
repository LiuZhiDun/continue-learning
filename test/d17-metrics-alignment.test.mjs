import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// D17 面板口径回归：直接执行 client.js 里的真实组件，核对数字背后的单位与含义。
const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");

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

const h = (type, props, ...children) => ({
  type,
  props: props ?? {},
  children: children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false),
});

function textOf(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return node && typeof node === "object" ? textOf(node.children) : "";
}

function walk(node, visit) {
  if (Array.isArray(node)) { node.forEach((child) => walk(child, visit)); return; }
  if (!node || typeof node !== "object") return;
  visit(node);
  walk(node.children, visit);
}

function englishDictionary() {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到英文文案表 EN");
  return new Function(`${src.slice(start, end)}\n};\nreturn EN;`)();
}

const TodayFlowGuide = new Function(
  "t", "h", "Chip",
  `${sliceFunction("TodayFlowGuide", "CardDetail")}\nreturn TodayFlowGuide;`,
)(t, h, function Chip() {});

test("D17：新卡帮助写明三项取最小，TodayFlowGuide 在每日总上限用尽时不再误报额度/库空", () => {
  const { newCardCounts, newCardHelp } = new Function(
    "t",
    `${sliceFunction("newCardCounts", "Hero")}\nreturn { newCardCounts, newCardHelp };`,
  )(t);
  const help = newCardHelp();
  for (const phrase of ["取三项中最小的一个", "新卡额度剩余", "待学总数", "每日总上限剩余", "今天已记录的回忆次数", "当前工作区"]) {
    assert.ok(help.includes(phrase), `帮助缺少口径：${phrase}`);
  }
  assert.ok(!help.includes("实际学习还受每日总上限影响") && !help.includes("当前项目"), "帮助不能保留被额度扣减前的旧口径");

  const pass = { queue: { due: { total: 0 }, newLearnable: 2, newAvailable: 9, newQuotaLeft: 4, capped: false } };
  const passTree = TodayFlowGuide({ data: pass, onFill: () => {} });
  assert.match(textOf(passTree), /先学一张新内容（今日可学 2 \/ 待学总数 9）/);

  const capped = { queue: { due: { total: 0 }, newLearnable: 0, newAvailable: 9, newQuotaLeft: 4, capped: true } };
  const cappedTree = TodayFlowGuide({ data: capped, onFill: () => {} });
  const cappedText = textOf(cappedTree);
  assert.match(cappedText, /今天的回忆次数已经达到每日总上限，暂时不能再开始新卡/);
  assert.ok(!cappedText.includes("卡库里暂时没有可学的新卡") && !cappedText.includes("新卡额度用完了"), "额度与库内新卡都还有时，不能误报为额度用完或库空");
  const buttons = [];
  walk(cappedTree, (node) => { if (node.type === "button") buttons.push(node); });
  assert.equal(buttons.length, 2);
  assert.ok(buttons.every((button) => button.props.disabled === true && button.props.onClick === undefined), "总上限用尽时引导不再承诺还有可开始的卡");

  const noCards = { queue: { due: { total: 0 }, newLearnable: 0, newAvailable: 0, newQuotaLeft: 4, capped: false } };
  const noCardsText = textOf(TodayFlowGuide({ data: noCards, onFill: () => {} }));
  assert.ok(noCardsText.includes("卡库里暂时没有可学的新卡") && !noCardsText.includes("每日总上限"), "额度未用完而库空时仍保留原提示");
  const noQuota = { queue: { due: { total: 0 }, newLearnable: 0, newAvailable: 9, newQuotaLeft: 0, capped: false } };
  const noQuotaText = textOf(TodayFlowGuide({ data: noQuota, onFill: () => {} }));
  assert.ok(noQuotaText.includes("新卡额度用完了") && !noQuotaText.includes("每日总上限"), "新卡额度用完而总上限未到时不误报总上限");
  assert.deepEqual(newCardCounts(capped.queue), { learnable: 0, available: 9, value: "0 / 9" });
});

test("D17：待复习页进行中会话用已回忆张数并标含低分，不暗示已经通过", () => {
  const MODE_LABELS = { light: "轻度", standard: "标准", deep: "深度" };
  const dummy = function Dummy() {};
  const useState = (initial) => [initial, () => {}];
  const ScreenReview = new Function(
    "t", "countOr", "previewSubset", "h", "useState", "relDueDay", "formatDueTime",
    "TIER_LABEL", "StackBar", "Hero", "Btn", "Card", "Chip", "Kicker", "ExpandableListRow", "MODE_LABELS",
    `${sliceNestedFunction("ScreenReview", "\n        function ScreenFinish")}\nreturn ScreenReview;`,
  )(t, (value, fallback) => (Number.isSafeInteger(value) ? value : fallback), () => "", h, useState,
    () => "今天", () => "", {}, dummy, dummy, dummy, dummy, dummy, dummy, dummy, MODE_LABELS);
  const tree = ScreenReview({
    data: {
      now: "2026-12-24T04:00:00Z", config: { dayStartHour: 4 },
      queue: { due: { total: 0, overdue: 0 }, cards: [] }, stages: null, future7: [],
      sessions: [
        { sessionId: "s1", mode: "standard", reviewed: 2, limit: 5 },
        { sessionId: "s2", mode: "deep", reviewed: 0, limit: 1 },
      ],
    },
    onCopy: () => {}, onFill: () => {}, go: () => {},
  });
  const text = textOf(tree);
  assert.ok(text.includes("标准 · 已回忆 2/5 张（含再次回忆）"), `已记录张数不能用「已过」暗示达标，并要写明含再次回忆；实际渲染：${text.slice(-500)}`);
  assert.ok(text.includes("深度 · 已回忆 0/1 张（含再次回忆）"), `实际渲染：${text.slice(-500)}`);
  assert.ok(!text.includes("已过 2/5") && !text.includes("标准 · 2/5 done"));
  assert.ok(host.includes("reviewed: session.reviewed.size") && host.includes("limit: session.limit"), "面板仍直接使用后端已记录张数/上限，不改额度或会话算法");
  assert.ok(src.includes('t("本会话进行中 · 已回忆 {0} 张（含再次回忆）", [sessionNow.reviewed ?? 0])'), "启动页同一会话的字段使用同一含低分口径");
  assert.ok(src.includes('t("{0} 次", [data.weekly?.totals?.reviews ?? 0])'), "启动页近 7 天复习只展示复习事件次数");
});

test("D17：今日空态以全量统计为准，不因预览行为空而与上方总数自相矛盾", () => {
  const createScreenToday = new Function(
    "t", "countOr", "previewSubset", "newCardCounts", "newCardHelp", "newCardLedger", "h",
    "Ring", "ExpandableFlatRow", "Chip", "Card", "Btn", "Spark", "TodayProgress", "TodayFlowGuide",
    "loc", "RATING_TEXT_4",
    `${sliceNestedFunction("ScreenToday", "\n    // 「能力」屏")}\nreturn ScreenToday;`,
  );
  const { countOr, previewSubset } = new Function("t", [
    sliceFunction("countOr", "previewSubset"),
    sliceFunction("previewSubset", "newCardHelp"),
    "return { countOr, previewSubset };",
  ].join("\n"))(t);
  const newCardCounts = new Function("t", `${sliceFunction("newCardCounts", "countOr")}\nreturn newCardCounts;`)(t);
  const dummy = function Dummy() {};
  const ScreenToday = createScreenToday(t, countOr, previewSubset, newCardCounts, () => "帮助", () => null, h,
    dummy, dummy, dummy, dummy, dummy, dummy, dummy, dummy, () => "zh-CN", []);
  const props = { onCopy: () => {}, onFill: () => {}, onChat: () => {}, go: () => {} };
  const data = {
    todayPlan: { newLearnable: 3, planned: 4, minutes: 8, streak: { current: 2 } },
    queue: {
      due: { total: 5, overdue: 1 }, newLearnable: 3, newAvailable: 4, capped: false,
      cards: [],
    },
    today: { cardCount: 2, reviews: 4, cards: [] },
    weekly: { days: [], totals: {} },
  };
  const text = textOf(ScreenToday({ ...props, data }));
  assert.ok(text.includes("5 张旧卡待复习") && text.includes("今日可学 3 张新内容，待学总数 4 张"), `上方统计仍展示全量：${text.slice(0, 1600)}`);
  assert.ok(!text.includes("今天还没有学习内容"), "全量待学/已过不为零时，即使预览行暂时为空也不能显示空态");

  const emptyText = textOf(ScreenToday({
    ...props,
    data: { todayPlan: null, queue: { due: { total: 0, overdue: 0 }, cards: [] }, today: { cardCount: 0, reviews: 0, cards: [] }, weekly: { days: [] } },
  }));
  assert.ok(emptyText.includes("今天还没有学习内容"), "真正全量都为零时仍显示今天空态");
});

test("D17：工具/能力说明是固定静态目录，相关新增文案中英齐备", () => {
  const EN = englishDictionary();
  const pairs = [
    [
      "今日可学：现在真正还能开始学的新卡数，取三项中最小的一个：① 新卡额度剩余（每天新卡上限减去今天已开始学的新卡）；② 待学总数（当前工作区里还没开始学的新卡，可学数不超过待学总数）；③ 每日总上限剩余（每日总上限减去今天已记录的回忆次数，包含新卡首学、旧卡回忆和想再确认后的再次回忆）。",
      "Available today: how many new cards you can actually start now — the smallest of three limits: ① remaining new-card allowance (the daily new-card limit minus new cards already started today); ② total waiting (new cards in the current workspace not started yet; available today can never exceed the total waiting); ③ remaining overall daily cap (the daily cap minus recall records logged today, including first learns, reviews, and another look after wanting to revisit).",
    ],
    [
      "今天的回忆次数已经达到每日总上限，暂时不能再开始新卡；明天回来就好。想先听讲解，可以直接说「先学一个新主题」，懂不懂都不急着收卡。",
      "Today's recall count has reached the daily cap, so no new cards can be started right now. Come back tomorrow — or say “learn a new topic first” to hear an explanation without rushing to make cards.",
    ],
    ["{0} · 已回忆 {1}/{2} 张（含再次回忆）", "{0} · {1}/{2} cards recalled (including another look)"],
    ["本会话进行中 · 已回忆 {0} 张（含再次回忆）", "Session in progress · {0} cards recalled (including another look)"],
    ["这里是固定能力说明，不是学习进度，也不是使用次数。", "This is a fixed capability catalog, not study progress or usage counts."],
    [" · {0} 项", " · {0} items"],
  ];
  for (const [zh, english] of pairs) {
    assert.ok(zh.split("{0}").length === english.split("{0}").length || (zh.includes("{0}") && english.includes("{0}")), `占位符数量错配：${zh}`);
    assert.equal(EN[zh], english, `英文缺失或错配：${zh}`);
  }
  const start = sliceFunction("ScreenStart", "ScreenPath");
  assert.ok(start.includes('t("这里是固定能力说明，不是学习进度，也不是使用次数。")'), "能力折叠区明确工具数是静态能力，不是进度或使用次数");
  assert.ok(start.includes('t(" · {0} 项", [CAP_ITEMS.filter((item) => item[0] === tier).length])'), "能力分档数量带单位，避免读成工具数");
  assert.ok(start.includes('t("近 7 天复习（次）"), t("{0} 次", [data.weekly?.totals?.reviews ?? 0])'), "近 7 天只取复习事件次数，不再用全部回忆事件回退");
  assert.ok(!start.includes("data.goal?.doneWeekReviews"), "启动页不再把 goal.doneWeekReviews 混入仅复习事件的统计格");
});
