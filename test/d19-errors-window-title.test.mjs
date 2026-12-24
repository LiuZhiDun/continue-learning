import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// D19：错题页所有标题/标签都跟随返回的 windowDays；中英文分别处理天数与次数的单复数。
const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

function englishDictionary() {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到英文文案表 EN");
  return new Function(`${src.slice(start, end)}\n};\nreturn EN;`)();
}

const EN = englishDictionary();
const t = (lang) => (key, vars) => {
  let text = lang === "en" ? (EN[key] ?? key) : key;
  if (Array.isArray(vars)) {
    vars.forEach((value, index) => { text = text.split(`{${index}}`).join(String(value)); });
  }
  return text;
};
const h = (type, props, ...children) => ({
  type, props: props ?? {}, children: children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false),
});
const Dummy = () => null;
const Kicker = (props) => h("kicker", props);

function screenErrors(lang) {
  const start = src.indexOf("    function ScreenErrors(");
  const end = src.indexOf("    function localizeRec(", start);
  assert.ok(start > 0 && end > start, "client.js 缺少完整的 ScreenErrors");
  return new Function(
    "t", "h", "Hero", "Btn", "Card", "Kicker", "Chip", "StackBar", "ExpandableListRow", "relDay",
    `${src.slice(start, end)}\nreturn ScreenErrors;`,
  )(t(lang), h, Dummy, Dummy, Dummy, Kicker, Dummy, Dummy, Dummy, () => "");
}

function headings(lang, { windowDays, total }) {
  const errors = { total, byType: {}, byTag: {}, recent: [], byCard: [], trend: {} };
  if (windowDays !== undefined) errors.windowDays = windowDays;
  const tree = screenErrors(lang)({ data: { errors }, onFill: () => {} });
  const hero = tree.children[0];
  assert.equal(hero.type, Dummy, "首块应是 Hero");
  return { kicker: hero.props.kicker, title: hero.props.title, statLabel: hero.props.stats[0][0], statValue: hero.props.stats[0][1] };
}

test("D19 中文：错题 kicker、标题、首格单位随实际 windowDays 变化，空态也使用同一窗口", () => {
  assert.deepEqual(headings("zh", { windowDays: 7, total: 3 }), {
    kicker: "常回看 · 近 7 天", title: "最近 7 天有 3 次想再确认", statLabel: "近 7 天想再确认", statValue: 3,
  });
  assert.deepEqual(headings("zh", { windowDays: 30, total: 1 }), {
    kicker: "常回看 · 近 30 天", title: "最近 30 天有 1 次想再确认", statLabel: "近 30 天想再确认", statValue: 1,
  });
  assert.deepEqual(headings("zh", { windowDays: 1, total: 0 }), {
    kicker: "常回看 · 近 1 天", title: "最近 1 天没有想再确认的记录", statLabel: "近 1 天想再确认", statValue: 0,
  });
  assert.deepEqual(headings("zh", { windowDays: 14, total: 0 }), {
    kicker: "常回看 · 近 14 天", title: "最近 14 天没有想再确认的记录", statLabel: "近 14 天想再确认", statValue: 0,
  });
});

test("D19 English：天数与次数的单复数各自正确，且数值来自 windowDays", () => {
  assert.deepEqual(headings("en", { windowDays: 1, total: 1 }), {
    kicker: "Revisits · last day", title: "The last day: 1 recall to revisit", statLabel: "last day to revisit", statValue: 1,
  });
  assert.deepEqual(headings("en", { windowDays: 1, total: 2 }), {
    kicker: "Revisits · last day", title: "The last day: 2 recalls to revisit", statLabel: "last day to revisit", statValue: 2,
  });
  assert.deepEqual(headings("en", { windowDays: 7, total: 0 }), {
    kicker: "Revisits · last 7 days", title: "The last 7 days: nothing marked for another look", statLabel: "last 7 days to revisit", statValue: 0,
  });
  assert.deepEqual(headings("en", { windowDays: 30, total: 1 }), {
    kicker: "Revisits · last 30 days", title: "The last 30 days: 1 recall to revisit", statLabel: "last 30 days to revisit", statValue: 1,
  });
  assert.deepEqual(headings("en", { windowDays: 14, total: 3 }), {
    kicker: "Revisits · last 14 days", title: "The last 14 days: 3 recalls to revisit", statLabel: "last 14 days to revisit", statValue: 3,
  });
});

test("D19 回退：旧数据缺 windowDays 时沿用 30 天，不残留固定标题", () => {
  assert.deepEqual(headings("zh", { total: 2 }), {
    kicker: "常回看 · 近 30 天", title: "最近 30 天有 2 次想再确认", statLabel: "近 30 天想再确认", statValue: 2,
  });
  assert.deepEqual(headings("en", { total: 2 }), {
    kicker: "Revisits · last 30 days", title: "The last 30 days: 2 recalls to revisit", statLabel: "last 30 days to revisit", statValue: 2,
  });
  const errorsBlock = src.slice(src.indexOf("    function ScreenErrors("), src.indexOf("    function localizeRec("));
  for (const stale of ["最近 30 天有 {0} 次没答稳", "最近 30 天没有明显卡点", "近 30 天没答稳", "错题 · 近 {0} 天"]) {
    assert.ok(!errorsBlock.includes(stale), `错题标题仍硬编码固定窗口：${stale}`);
  }
  assert.ok(!src.includes('"最近 30 天有 {0} 次没答稳":') && !src.includes('"最近 30 天没有明显卡点":') && !src.includes('"近 30 天没答稳":'), "旧固定标题词条应随动态标题移除");
});
