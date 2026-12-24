// 人本主义文案契约：面板、宿主给模型的公开协议与工具说明、核心流程提示，
// 都只陈述可核对的事实与用户自报感受，不把学习变成评判。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";
import { cardFixture, tempStore } from "./helpers.mjs";
import { addCards } from "../src/core/cards.mjs";
import { LOOP_STAGES } from "../src/core/sop.mjs";
import { errorView, weeklySummary } from "../src/core/status.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const client = fs.readFileSync(path.join(root, "client.js"), "utf8");

const hostHome = fs.mkdtempSync(path.join(os.tmpdir(), "cl-human-centered-"));
const hostGlobal = path.join(hostHome, "global");
fs.mkdirSync(hostGlobal);
process.env.CONTINUE_LEARNING_GLOBAL_DIR = hostGlobal;
fs.writeFileSync(path.join(hostGlobal, "global.json"), JSON.stringify({ workspaces: { demo: { enabled: true } } }));
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { apply } = await import("../src/hosts/dsh/index.mjs");
const registered = new Map();
const promptSections = [];
apply({
  effect(fn) { return fn(); },
  inject(deps, fn) {
    if (deps.includes("tools")) {
      return fn({
        effect: (register) => register(),
        tools: { register(definition) { registered.set(definition.name, definition); return () => {}; } },
        systemPrompt: {
          getSectionOrder() { return 5000; },
          section(spec) { promptSections.push(spec.text); return () => {}; },
        },
      });
    }
    if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register() { return () => {}; } } } });
    return () => {};
  },
  logger: { info() {}, warn() {}, error() {} },
}, {});

const prompt = promptSections[0] ?? "";

// 这些词只描述学习评判；允许技术错误里的“失败”，故不把“失败”列入。
const BANNED_ZH = [
  "错题", "错因", "低分", "弱项", "达标", "掌握", "盲区", "水平", "表现",
  "卡住", "没答稳", "卡点", "判分", "评分", "打分", "已过", "薄弱", "答错",
  "正确率", "及格", "排名", "分数", "得分", "易忘", "稳了",
];
// 英文值允许技术错误（failed/went wrong）、时间 passed 和否定句 not a judgment of ability。
const BANNED_EN = /\b(?:weak(?:ness|nesses|er)?|mistakes?|scores?|graded?|grading|mastery|shaky|solid|low[- ](?:rated?|score)|pass rate|grade|grades)\b/i;

function violations(text, terms) {
  return terms.filter((term) => text.includes(term));
}

// 公开协议可以明确声明“不给分数/不展示分数”这类边界；只把真正落到用户身上的评判词算违规。
function allowScoreBoundaryDisclaimers(text) {
  return text
    .replaceAll("不给分数、等级、通过或不通过", "不给等级、通过或不通过")
    .replaceAll("不展示分数、等级或能力评价", "不展示等级或能力评价")
    .replaceAll("不展示分数、不给能力贴标签", "只陈述次数、不给能力贴标签");
}

test("面板（中文）：公开文案不再出现评判、分数或旧能力标签", () => {
  assert.deepEqual(violations(client, BANNED_ZH), []);
  for (const phrase of ["想再听一遍", "想再确认", "今天已回忆", "回忆线索", "按自己的节奏", "最近比较顺手", "想再熟悉一下", "只陈述回忆次数"]) {
    assert.ok(client.includes(phrase), `缺少人本措辞：${phrase}`);
  }
  assert.ok(!client.includes("这次按「有点卡」记"), "旧评判式四键提示不应回归");
  assert.ok(!client.includes("让用户自己回忆，再展示判据"), "做题提示不应把过程说成判分");
});

test("面板（英文）：真实 EN 词典中的自报与回看措辞不带评判", () => {
  const start = client.indexOf("const EN = ");
  const end = client.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到客户端英文词典");
  const en = new Function("return " + client.slice(start + "const EN = ".length, end + 2))();
  assert.equal(typeof en, "object");
  assert.ok(Object.keys(en).length > 700);
  const bad = [];
  for (const [key, value] of Object.entries(en)) {
    if (typeof value !== "string") continue;
    // 只检查面向用户的译文；键里保留的旧中文兼容词不是显示内容。
    if (BANNED_EN.test(value) && !/failed|Something went wrong|has arrived or passed|not a judgment of your ability/i.test(value)) {
      bad.push(`${key} → ${value}`);
    }
  }
  assert.deepEqual(bad, [], "英文词典里仍有评价性用语");
  assert.equal(en["没想起来"], "Forgot");
  assert.equal(en["想起了一部分"], "Partly recalled");
  assert.equal(en["想起来了"], "Got it");
  assert.equal(en["很顺畅"], "Recalled easily");
  assert.equal(en["回忆线索"], "Recall note");
  assert.equal(en["常回看"], "Revisits");
  assert.equal(en["今天已回忆"], "Recalled today");
  assert.equal(en["想再熟悉一下"], "Worth another look");
  assert.equal(en["最近比较顺手"], "Feels comfortable lately");
  assert.match(en["回忆=总次数；「想起来了」包括当时自报想起来了或很顺畅的次数。仅记录当时的回忆感受，不是对你的能力判断。"], /only records how the recall felt.*not a judgment of your ability/);
});

test("宿主给模型的公开协议：复述、对照来源，不给分数或能力结论", () => {
  assert.equal(promptSections.length, 1, "协议段应恰好注册一次");
  assert.deepEqual(violations(allowScoreBoundaryDisclaimers(prompt), BANNED_ZH), []);
  for (const phrase of [
    "不给分数、等级、通过或不通过",
    "由用户自己选，只如实记录用户的自报感受，不替用户下结论",
    "也不对用户的能力下结论",
    "不编造「你应该记得」",
    "只描述回忆里的内容和可选的补充",
    "只陈述这些实际观察和可选 nextStep，不下评价性结论",
    "只描述那一刻的自报感受，不等于已经记牢，也不代表后续安排",
    "先让用户自己回忆，再展示判据",
  ]) {
    assert.ok(prompt.includes(phrase), `协议缺少人本约束：${phrase}`);
  }
});

test("全部已注册工具的公开说明与参数描述不含评判词，并保留自报口径", () => {
  assert.ok(registered.size >= 40, "宿主工具注册数量异常，不能把空集当作通过");
  const bad = [];
  for (const [name, definition] of registered) {
    const publicText = [definition.description ?? "", JSON.stringify(definition.parameters ?? {})].join("\n");
    const hits = violations(allowScoreBoundaryDisclaimers(publicText), BANNED_ZH);
    if (hits.length) bad.push(`${name}: ${hits.join("、")}`);
  }
  assert.deepEqual(bad, []);
  assert.match(registered.get("cl_record_review").description, /rating 0–5 是内部调度字段，按用户自报感受记.*先让用户自己回想并说出感受，不由你替用户下判断.*只如实回顾这次想到的内容或用户的自报感受，不写评价理由/s);
  assert.match(registered.get("cl_finish_session").description, /只表示那一刻的感受，不等于已记牢或已排长间隔/);
  assert.match(registered.get("cl_coach_status").description, /只描述历史自报，不是能力衡量.*不是对用户的结论/s);
  assert.match(registered.get("cl_errors").description, /按回忆线索\/标签分组.*只陈述事实，不评价用户/s);
  assert.match(registered.get("cl_weekly").description, /只陈述事实，不评价用户/s);
  assert.match(registered.get("cl_start_session").description, /开始一轮学习/);
  assert.ok(prompt.includes("先让用户自己回忆，再展示判据"));
});

test("核心流程、出题状态与建卡报错只陈述事实，不评判用户", () => {
  const flow = JSON.stringify(LOOP_STAGES);
  assert.deepEqual(violations(flow, BANNED_ZH), []);
  const review = LOOP_STAGES.find((item) => item.id === "review");
  assert.ok(review, "缺少回忆步骤");
  assert.equal(review.label, "记录回忆感受");
  assert.match(review.hint, /按自己此刻的真实感受选 1–4（想再听一遍到很顺畅），5 可选/);
});

test("缺外部来源对照要点时仍拒绝建卡，但用中性原因说明", async () => {
  const { store } = await tempStore();
  assert.throws(
    () => addCards(store, { cards: [{ front: "外部事实题", source: { kind: "web", ref: "https://example.invalid/a", title: "来源" } }] }),
    (error) => {
      assert.equal(error.code, "E_VALIDATE");
      assert.match(error.message, /必须给 criteria 对照要点：没有对照要点，只能凭印象回顾，难以核对来源/);
      assert.ok(!/判分|评分/.test(error.message));
      return true;
    },
  );
});

test("英文面板：服务端动态回忆线索/下一步/每周建议都有译文，旧评判式建议键已清除", async () => {
  const start = client.indexOf("const EN = ");
  const end = client.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到客户端英文词典");
  const en = new Function("return " + client.slice(start + "const EN = ".length, end + 2))();
  const tEn = (key, vars = []) => {
    let text = en[key] ?? key;
    vars.forEach((value, index) => { text = text.split(`{${index}}`).join(String(value)); });
    return text;
  };
  const recStart = client.indexOf("    function localizeRec(line) {");
  const recEnd = client.indexOf("\n    function ScreenTrends", recStart);
  assert.ok(recStart > 0 && recEnd > recStart, "找不到 Weekly 建议本地化函数");
  const localizeRec = new Function("t", `${client.slice(recStart, recEnd)}\nreturn localizeRec;`)(tEn);
  const now = new Date("2026-12-23T10:00:00+08:00");
  const translated = (zh, label) => {
    assert.equal(typeof en[zh], "string", `${label} 缺少英文译文：${zh}`);
    assert.notEqual(en[zh], zh, `${label} 英文模式回落成中文`);
    assert.ok(en[zh].length >= 20, `${label} 英文译文异常短`);
  };
  const makeStore = async (tags, reviews) => {
    const { store } = await tempStore();
    const id = "hc-dynamic-card";
    store.appendCardEvent(cardFixture({ id, project: "demo", front: "一张卡", tags }), "card_created");
    reviews.forEach((review, index) => store.appendReview({
      id: `hc-dynamic-review-${index}`,
      cardId: id,
      project: "demo",
      reviewedAt: new Date(now.getTime() - 60000 * (reviews.length - index)).toISOString(),
      rating: review.rating,
      reviewKind: index === 0 ? "learn" : "review",
      ...(review.errorType ? { errorType: review.errorType } : {}),
    }));
    return store;
  };
  const errorSteps = new Map();
  errorSteps.set("没有记录", errorView(await makeStore([], []), { now }).nextStep);
  errorSteps.set("反复想听", errorView(await makeStore(["阅读"], [
    { rating: 2, errorType: "concept" }, { rating: 2, errorType: "concept" },
  ]), { now }).nextStep);
  for (const errorType of ["concept", "step", "boundary", "expression"]) {
    errorSteps.set(errorType, errorView(await makeStore([], [{ rating: 2, errorType }]), { now }).nextStep);
  }
  errorSteps.set("无回忆线索的回退", errorView(await makeStore([], [{ rating: 1 }]), { now }).nextStep);
  assert.equal(errorSteps.size, 7, "七个服务端 nextStep 分支应有七条不同文案");
  for (const [label, zh] of errorSteps) translated(zh, `nextStep（${label}）`);

  const emptyWeek = weeklySummary(await makeStore([], []), { now });
  assert.equal(emptyWeek.recommendations[0], "这周还没复习；从 3 张该复习的卡开始就够了。");
  assert.equal(localizeRec(emptyWeek.recommendations[0]), en["这周还没复习；从 3 张该复习的卡开始就够了。"]);
  const taggedWeek = weeklySummary(await makeStore(["阅读"], [{ rating: 2 }, { rating: 2 }]), { now });
  assert.equal(taggedWeek.recommendations[0], "这周你常回看「阅读」；想的话，下周也可以再翻翻这些内容。");
  translated("这周你常回看「{0}」；想的话，下周也可以再翻翻这些内容。", "每周建议（带标签模板）");
  assert.equal(localizeRec(taggedWeek.recommendations[0]), tEn("这周你常回看「{0}」；想的话，下周也可以再翻翻这些内容。", ["阅读"]));
  const steadyWeek = weeklySummary(await makeStore([], [{ rating: 4 }]), { now });
  assert.equal(steadyWeek.recommendations[0], "这周没有特别反复回看的主题；按自己的节奏来就好。");
  translated(steadyWeek.recommendations[0], "每周建议（回退）");
  assert.equal(localizeRec(steadyWeek.recommendations[0]), en[steadyWeek.recommendations[0]]);

  for (const oldKey of [
    "这周按自己的节奏来就好。",
    "这周没有反复回看的主题；按自己的节奏来就好。",
    "这周常回看的是「{0}」；想的话，可以回头再看看这些卡。",
    "优先补概念：把定义、边界与反例各做成一张小卡，先用自己的话复述再对照判据。",
    "优先拆步骤：把流程按先后拆成小问题，逐步确认每一步的判断依据。",
    "优先补边界：为易混条件各加一张对照卡，先判断「什么时候不适用」。",
    "优先练表达：先用自己的话讲一遍，再对照判据补漏，不背原文。",
    "可以先看看回忆线索或标签里常见的主题，再决定下次想回看哪几张卡。",
  ]) assert.ok(!Object.hasOwn(en, oldKey), `旧评判式建议键仍在英文词典中：${oldKey}`);
});
