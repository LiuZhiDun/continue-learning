import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DEFAULT_CONFIG, SETTINGS_SPEC } from "../src/core/config.mjs";
import { buildQueue } from "../src/core/queue.mjs";
import { cardFixture, tempStore, NOW } from "./helpers.mjs";

// D20：设置帮助、输入范围与面板承诺必须和真实额度算法说同一件事。
const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

function sliceNestedFunction(name, endMarker) {
  const start = src.indexOf(`        function ${name}(`);
  const end = src.indexOf(endMarker, start + 1);
  assert.ok(start > 0 && end > start, `client.js 缺少 ${name} 的完整实现`);
  return src.slice(start, end);
}

function interpolate(text, vars = []) {
  return String(text).replace(/\{(\d+)\}/g, (_, index) => String(vars[Number(index)] ?? ""));
}

const t = (key, vars) => interpolate(key, vars);

function englishDictionary() {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到英文文案表 EN");
  return new Function(`${src.slice(start, end)}\n};\nreturn EN;`)();
}

const EN = englishDictionary();
const tEn = (key, vars) => interpolate(EN[key] ?? key, vars);

function loadSettingFacts(translate) {
  const start = src.indexOf("    const SETTING_NUMBER_RULES = Object.freeze({");
  const end = src.indexOf("    function Hero(", start + 1);
  assert.ok(start > 0 && end > start, "找不到设置帮助的单一事实来源 SETTING_NUMBER_RULES");
  return new Function(
    "t",
    `${src.slice(start, end)}
return { SETTING_NUMBER_RULES, settingRange, dayStartHourHelp, dailyCapHelp, newPerDayHelp };`,
  )(translate);
}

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

function renderReviewWithStages(translate) {
  const dummy = function Dummy() {};
  const useState = (initial) => [initial, () => {}];
  const MODE_LABELS = { light: "轻度", standard: "标准", deep: "深度" };
  const ScreenReview = new Function(
    "t", "countOr", "previewSubset", "h", "useState", "relDueDay", "formatDueTime",
    "TIER_LABEL", "StackBar", "Hero", "Btn", "Card", "Chip", "Kicker", "ExpandableListRow", "MODE_LABELS",
    `${sliceNestedFunction("ScreenReview", "\n        function ScreenFinish")}\nreturn ScreenReview;`,
  )(translate, (value, fallback) => (Number.isSafeInteger(value) ? value : fallback), () => "", h, useState,
    () => "今天", () => "", {}, dummy, dummy, dummy, dummy, dummy, dummy, dummy, MODE_LABELS);
  return ScreenReview({
    data: {
      now: "2026-12-24T04:00:00Z", config: { dayStartHour: 4 },
      queue: { due: { total: 0, overdue: 0 }, cards: [] },
      stages: { counts: { learning: 1, review: 1, scheduled: 1 }, learning: [], review: [], scheduled: [] },
      future7: [], sessions: [],
    },
    onCopy: () => {}, onFill: () => {}, go: () => {},
  });
}

test("D20：设置范围、默认值、悬停帮助与中英文来自同一份事实，旧单位/旧承诺移除", () => {
  const zh = loadSettingFacts(t);
  const en = loadSettingFacts(tEn);
  for (const key of Object.keys(zh.SETTING_NUMBER_RULES)) {
    assert.equal(zh.SETTING_NUMBER_RULES[key].min, SETTINGS_SPEC[key].min, `${key} 最小值必须与后端 SETTINGS_SPEC 一致`);
    assert.equal(zh.SETTING_NUMBER_RULES[key].max, SETTINGS_SPEC[key].max, `${key} 最大值必须与后端 SETTINGS_SPEC 一致`);
    assert.equal(zh.SETTING_NUMBER_RULES[key].fallback, DEFAULT_CONFIG[key], `${key} 回退值必须与后端 DEFAULT_CONFIG 一致`);
    assert.deepEqual(zh.settingRange(key), [SETTINGS_SPEC[key].min, SETTINGS_SPEC[key].max]);
  }

  assert.equal(zh.dayStartHourHelp(), "几点算「新的一天」：影响该复习的卡与今日额度的切分，0–23 点。");
  assert.equal(en.dayStartHourHelp(), "When a new day starts: it sets how due cards and today's allowances are split; 0–23 hours.");

  const dailyZh = zh.dailyCapHelp();
  for (const phrase of ["多少次回忆", "含新卡首学", "旧卡回忆", "想再确认后的再次回忆", "每次记录都计入", "不按卡片去重", "总上限的剩余次数", "旧卡复习", "今天可开始的新卡", "1–500"]) {
    assert.ok(dailyZh.includes(phrase), `每日总上限帮助缺少口径：${phrase}`);
  }
  assert.ok(!dailyZh.includes("张该复习的卡") && !dailyZh.includes("每日上限"), "不能把每日总上限说成仅旧卡张数");
  const dailyEn = en.dailyCapHelp();
  assert.equal(dailyEn, "Maximum recall records per day (including first learns of new cards, reviews of old cards, and another look after a partial recall). Every record counts; cards are not deduplicated. The remaining overall allowance also limits due-card reviews and new cards you can start today; 1–500.");
  for (const phrase of ["recall records", "first learns", "Every record counts", "not deduplicated", "remaining overall allowance", "due-card reviews", "new cards you can start today", "1–500"]) {
    assert.ok(dailyEn.includes(phrase), `English daily-cap help missing: ${phrase}`);
  }

  const newZh = zh.newPerDayHelp();
  for (const phrase of ["开始学多少张新卡", "当天首次被回忆的去重卡片数", "不是新建卡数", "当天有效", "不结转", "0 表示不开放新卡额度", "不会开始新卡", "深聊", "没有该复习的旧卡", "仍可取 1 张新卡", "0–100"]) {
    assert.ok(newZh.includes(phrase), `每天新卡帮助缺少口径：${phrase}`);
  }
  assert.ok(!newZh.includes("每天最多引入") && !newZh.includes("0 表示只复习"), "不能把新卡额度说成建卡数或把 0 说成只复习");
  const newEn = en.newPerDayHelp();
  assert.equal(newEn, "Maximum new cards you can start each day, counted by distinct cards recalled for the first time that day — not by how many cards were created. The allowance is for that day only and does not roll over. 0 means no new-card allowance: standard, light and new-only sessions will not start new cards. A deep session may still pick 1 new card when no due card exists and the overall daily cap has room; 0–100.");
  for (const phrase of ["distinct cards recalled for the first time", "not by how many cards were created", "does not roll over", "0 means no new-card allowance", "deep session", "no due card", "1 new card", "0–100"]) {
    assert.ok(newEn.includes(phrase), `English new-card help missing: ${phrase}`);
  }

  assert.ok(src.includes('t("每日总上限 {0} 次", [data.config?.dailyCap ?? SETTING_NUMBER_RULES.dailyCap.fallback])'), "启动页底部必须用次数单位及同一回退值");
  assert.ok(src.includes('numberRow(t("每日总上限（次）"), "dailyCap", config.dailyCap ?? SETTING_NUMBER_RULES.dailyCap.fallback, SETTING_NUMBER_RULES.dailyCap.min, SETTING_NUMBER_RULES.dailyCap.max, dailyCapHelp())'), "每日总上限输入必须共用同一范围/回退值/帮助");
  assert.ok(src.includes('numberRow(t("每天新卡（张）"), "newPerDay", config.newPerDay ?? SETTING_NUMBER_RULES.newPerDay.fallback, SETTING_NUMBER_RULES.newPerDay.min, SETTING_NUMBER_RULES.newPerDay.max, newPerDayHelp())'), "每天新卡输入必须共用同一范围/回退值/帮助");
  assert.ok(src.includes('numberRow(t("一天开始于（点）"), "dayStartHour", config.dayStartHour ?? SETTING_NUMBER_RULES.dayStartHour.fallback, SETTING_NUMBER_RULES.dayStartHour.min, SETTING_NUMBER_RULES.dayStartHour.max, dayStartHourHelp())'), "一天开始于输入必须共用同一范围/回退值/帮助");
  assert.ok(src.includes('t("每天新卡 {0} 张", [data.config?.newPerDay ?? SETTING_NUMBER_RULES.newPerDay.fallback])'), "启动页底部新卡数量必须用同一回退值，不能保留前端默认值副本");
  assert.ok(src.includes('const dayStartHour = Number(data.config?.dayStartHour ?? SETTING_NUMBER_RULES.dayStartHour.fallback);'), "待复习页日界必须用同一回退值，不能保留前端默认值副本");
  assert.ok(src.includes('const rule = SETTING_NUMBER_RULES.dayStartHour;\n      const hour = Number.isFinite(Number(dayStartHour)) ? Math.min(rule.max, Math.max(rule.min, Number(dayStartHour))) : rule.fallback;'), "日界分桶的上下限与回退值必须来自同一数字规则");
  for (const oldText of ["每日上限（张）", "每日上限 {0} 张", "一天最多复习多少张该复习的卡", "每天最多引入多少张新卡；0 表示只复习、不学新卡。", "今天刚接触，短间隔内还会再见到", "还没到复习时间，按 FSRS 的间隔往后排"]) {
    assert.ok(!src.includes(oldText), `旧口径残留：${oldText}`);
  }
});

test("D20：待复习分组提示按真实阶段说明，不再把学习中限定为今天刚学或把已排期说成没到复习", () => {
  const zhText = textOf(renderReviewWithStages(t));
  for (const hint of ["还在短间隔巩固，已排好下一次回忆；不只限今天开始学的卡。", "已到约定时间或已逾期，现在可以回忆。", "还没到约定时间，按 FSRS 排好的间隔，到约定时间后再回忆。"]) {
    assert.ok(zhText.includes(hint), `实际待复习渲染缺少新提示：${hint}`);
  }
  const enText = textOf(renderReviewWithStages(tEn));
  for (const hint of [
    "Still being consolidated at a short interval, with the next recall already scheduled; this is not limited to cards first studied today.",
    "The scheduled time has arrived or passed; you can recall it now.",
    "Not due yet; recall it when it becomes due after the interval scheduled by FSRS.",
  ]) {
    assert.ok(enText.includes(hint), `English review render missing: ${hint}`);
  }
  assert.ok(!src.includes('["learning", "学习中", "今天刚接触，短间隔内还会再见到"]'));
  assert.ok(!src.includes('["scheduled", "已排期", "还没到复习时间，按 FSRS 的间隔往后排"]'));
});

test("D20：每日总上限按回忆次数计，重复回忆同卡与低分重来都计入，剩余次数同时约束旧卡和新卡", async () => {
  const { store } = await tempStore();
  const now = NOW;
  for (let i = 0; i < 5; i += 1) {
    store.appendCardEvent(cardFixture({
      id: `due-${i}`, project: "p1", tags: [],
      due: new Date(now.getTime() - (i + 1) * 1000).toISOString(),
    }), "card_created");
  }
  for (let i = 0; i < 3; i += 1) {
    store.appendCardEvent(cardFixture({
      id: `new-${i}`, project: "p1", state: "new", tags: [],
      due: now.toISOString(), reps: 0, createdAt: new Date(now.getTime() - (3 - i) * 1000).toISOString(),
    }), "card_created");
  }
  const log = (id, cardId, secondsAgo, rating, reviewKind) => store.appendReview({
    v: 1, id, cardId, sessionId: "s1", project: "p1", rating, reviewKind,
    reviewedAt: new Date(now.getTime() - secondsAgo * 1000).toISOString(), durationMs: 1000,
  });
  // due-0 是以前学过、今天该复习的旧卡：昨天的首次回忆早已发生，今天重来只计总回忆次数，不占今天的新卡额度。
  store.appendReview({
    v: 1, id: "r-old", cardId: "due-0", sessionId: "s-old", project: "p1", rating: 3, reviewKind: "review",
    reviewedAt: new Date(now.getTime() - 86400000).toISOString(), durationMs: 1000,
  });
  log("r1", "due-0", 30, 1, "review");
  log("r2", "due-0", 20, 4, "relearn");
  log("r3", "new-0", 10, 3, "learn");

  const queue = buildQueue(store, { now, project: "p1", mode: "standard", dayStartHour: 4, dailyCap: 4, newPerDay: 5 });
  assert.equal(queue.items.length, 1, "4 次总上限已记 3 次（同卡重来算 2 次），只剩 1 个名额");
  assert.equal(queue.new.quotaLeft, 4, "同卡低分重来不消耗新卡额度，只有首次回忆的新卡计 1 张");
  assert.equal(queue.new.learnable, 1, "今天可学新卡还要受总上限的 1 个剩余名额限制");
  assert.equal(queue.capped, false);

  const exhausted = buildQueue(store, { now, project: "p1", mode: "deep", dayStartHour: 4, dailyCap: 3, newPerDay: 5 });
  assert.deepEqual(exhausted.items, [], "总上限用尽后深聊也不能再取卡");
  assert.equal(exhausted.capped, true);
});

test("D20：每天新卡按当天首次被回忆的去重卡数计，不按新建卡数；0 时标准/轻度/只出新卡均不给新卡，深聊仅无旧卡可回忆时可取 1 张", async () => {
  const { store } = await tempStore();
  const now = NOW;
  for (let i = 0; i < 3; i += 1) {
    store.appendCardEvent(cardFixture({
      id: `n${i + 1}`, project: "p1", state: "new", tags: [], due: now.toISOString(), reps: 0,
      createdAt: new Date(now.getTime() - (3 - i) * 1000).toISOString(),
    }), "card_created");
  }
  const ask = (mode, extra = {}) => buildQueue(store, { now, project: "p1", mode, dayStartHour: 4, dailyCap: 50, newPerDay: 2, ...extra });
  const initial = ask("standard");
  assert.deepEqual(initial.items.map((card) => card.id), ["n1", "n2"], "新建 3 张且今天尚无回忆时，额度仍是 2 张，不从 createdAt 扣");
  assert.equal(initial.new.quotaLeft, 2);

  const learn = (cardId, secondsAgo, reviewKind) => store.appendReview({
    v: 1, id: `log-${cardId}-${secondsAgo}`, cardId, sessionId: "s1", project: "p1", rating: 3, reviewKind,
    reviewedAt: new Date(now.getTime() - secondsAgo * 1000).toISOString(), durationMs: 1000,
  });
  learn("n1", 20, "learn");
  learn("n1", 10, "relearn");
  store.cards.get("n1").state = "learning";
  store.cards.get("n1").due = new Date(now.getTime() + 86400000).toISOString();
  const afterFirst = ask("standard");
  assert.equal(afterFirst.new.quotaLeft, 1, "同一天再次回忆 n1 不重复扣新卡额度");
  assert.deepEqual(afterFirst.items.map((card) => card.id), ["n2"], "当天已首次学 1 张，只剩 1 个新卡名额");

  learn("n2", 5, "learn");
  store.cards.get("n2").state = "learning";
  store.cards.get("n2").due = new Date(now.getTime() + 86400000).toISOString();
  for (const mode of ["standard", "light", "new"]) {
    const none = ask(mode);
    assert.equal(none.new.quotaLeft, 0, `${mode}：两张新卡已开始，额度用完`);
    assert.deepEqual(none.items, [], `${mode}：新卡额度 0 后不能给新卡`);
  }
  const deepWhenFreshOnly = ask("deep", { newPerDay: 0 });
  assert.equal(deepWhenFreshOnly.new.quotaLeft, 0);
  assert.deepEqual(deepWhenFreshOnly.items.map((card) => card.id), ["n3"], "newPerDay=0 时深聊在无该复习旧卡时仍可取 1 张新卡，帮助需写明这一例外");

  store.appendCardEvent(cardFixture({
    id: "due-deep", project: "p1", tags: [], due: new Date(now.getTime() - 1000).toISOString(),
  }), "card_created");
  const deepWithDue = ask("deep", { newPerDay: 0 });
  assert.deepEqual(deepWithDue.items.map((card) => card.id), ["due-deep"], "深聊优先该复习的旧卡，不混新卡");
});
