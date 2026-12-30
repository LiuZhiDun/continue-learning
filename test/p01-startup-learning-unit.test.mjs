import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { updatePlan, planView } from "../src/core/plan.mjs";
import { tempStore } from "./helpers.mjs";

const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

function enDictionary() {
  const start = client.indexOf("const EN = {");
  const end = client.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到 EN 词条");
  return new Function(`${client.slice(start, end)}\n};\nreturn EN;`)();
}

function flattenText(node, out = []) {
  if (node === null || node === undefined || typeof node === "boolean") return out;
  if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return out; }
  if (Array.isArray(node)) { for (const child of node) flattenText(child, out); return out; }
  if (typeof node === "object") flattenText(node.children, out);
  return out;
}

// 隔离 demo-project 的 6 个可执行叶子：2 done、1 active、3 todo；其中既有节、也有章级实践。
async function demoPlan() {
  const { store } = await tempStore();
  updatePlan(store, {
    nodes: [
      { id: "n1", title: "阶段一 记忆基础", kind: "concept", status: "todo" },
      { id: "n1.1", title: "第一章 记忆如何发生", kind: "concept", status: "todo", dependsOn: ["n1"] },
      { id: "n1.1.1", title: "1.1 记忆是什么", kind: "concept", status: "done", dependsOn: ["n1.1"] },
      { id: "n1.1.2", title: "1.2 记忆如何编码", kind: "concept", status: "done", dependsOn: ["n1.1.1"] },
      { id: "n1.1.3", title: "1.3 记忆如何提取", kind: "practice", status: "todo", dependsOn: ["n1.1.2"] },
      { id: "n1.2", title: "第二章 把记忆变成能力", kind: "practice", status: "active", dependsOn: ["n1.1"] },
      { id: "n1.2.1", title: "2.1 提取练习", kind: "practice", status: "active", dependsOn: ["n1.2"] },
      { id: "n1.2.2", title: "2.2 交错与迁移", kind: "practice", status: "todo", dependsOn: ["n1.2.1"] },
      { id: "n1.2.3", title: "2.3 间隔与复习", kind: "project", status: "todo", dependsOn: ["n1.2.2"] },
    ],
  });
  return { store, plan: planView(store) };
}

function renderStart(plan, lang = "zh") {
  const en = enDictionary();
  const t = (key, args = []) => {
    const template = lang === "en" ? en[key] : key;
    assert.notEqual(template, undefined, `缺少 ${lang} 词条：${key}`);
    return String(template).replace(/\{(\d+)\}/g, (match, index) => (args[Number(index)] === undefined ? match : String(args[Number(index)])));
  };
  const h = (tag, props, ...children) => {
    const flat = children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false);
    if (typeof tag === "function") return tag({ ...(props ?? {}), children: flat });
    return { tag, props: props ?? {}, children: flat };
  };
  const Card = ({ children }) => h("section", null, children);
  const Kicker = ({ children }) => h("div", null, children);
  const Chip = ({ children }) => h("span", null, children);
  const Btn = ({ children, onClick, disabled }) => h("button", { onClick, disabled }, children);
  const Hero = ({ kicker, title, sub, actions = [], stats = [] }) => h("header", null,
    h("div", null, kicker),
    h("div", null, title),
    h("div", null, sub),
    h("div", null, actions),
    h("div", null, stats.map(([label, value]) => h("div", null, String(value), " ", label))));
  const TodayProgress = () => h("div", null);
  const GoalWeekActivity = () => h("div", null);
  const LearningFlow = () => h("div", null);
  const start = client.indexOf("    function ScreenStart(");
  const end = client.indexOf("\n    function nextPlanNode(", start);
  assert.ok(start >= 0 && end > start, "找不到启动屏实现");
  const ScreenStart = new Function(
    "h", "t", "nextPlanNode", "startDueDisplay", "newCardCounts", "newCardLedger", "goalWeekOf", "loc",
    "Card", "Kicker", "Chip", "Btn", "Hero", "TodayProgress", "GoalWeekActivity", "LearningFlow",
    "PHASE_LABEL", "newCardHelp", "TOOL_COUNT", "CAP_ITEMS", "SETTING_NUMBER_RULES",
    `${client.slice(start, end)}\nreturn ScreenStart;`,
  )(
    h, t,
    (value) => value?.activeNode ?? value?.nodes?.find((node) => node.status !== "done") ?? null,
    () => ({ label: "该复习", total: 0, wrap: false, help: null }),
    () => ({ learnable: 0, available: 0, value: "0 / 0" }),
    () => null,
    () => null,
    () => "zh-CN",
    Card, Kicker, Chip, Btn, Hero, TodayProgress, GoalWeekActivity, LearningFlow,
    { beginner: "从零开始", some: "有点基础", solid: "直接验证" },
    () => "新卡额度帮助",
    42,
    [],
    { newPerDay: { fallback: 5 }, dailyCap: { fallback: 18 } },
  );
  const tree = ScreenStart({
    data: {
      goal: { title: "验收新目标", daysLeft: 38 },
      goalMeta: { outcome: "验收旧成果", weeklyMinutes: 240 },
      plan,
      queue: { due: { total: 0, overdue: 0 } },
      todayPlan: { streak: { current: 0 } },
      weekly: { totals: { reviews: 0 } },
      config: { newPerDay: 5, dailyCap: 18, guidance: "quiet" },
    },
    onCopy() {}, onFill() {}, onChat() {}, go() {},
  });
  return { tree, text: flattenText(tree).join(" ") };
}

test("P01：启动页下一步按学习项显示真实计划进度，中英文一致", async () => {
  const { plan } = await demoPlan();
  assert.deepEqual(plan.progress, { done: 2, total: 6, percent: 33 }, "复现基线：6 个叶子学习项中已完成 2 个");
  assert.equal(plan.activeNode?.id, "n1.2.1");
  assert.equal(plan.activeNode?.title, "2.1 提取练习");

  const zh = renderStart(plan);
  assert.ok(zh.text.includes("下一步 2/6 个学习项"), `中文应把叶子总数称学习项，实际：${zh.text}`);
  assert.ok(zh.text.includes("2.1 提取练习") && zh.text.includes("先学") && zh.text.includes("查看路径图"), "下一步标题与入口保持不变");
  assert.ok(!/\b2\/6\s*章/.test(zh.text), "旧的 2/6 章不应再出现在启动页");

  const en = renderStart(plan, "en");
  assert.ok(en.text.includes("Next step 2/6 learning items"), `英文应称 learning items，实际：${en.text}`);
  assert.ok(!/\b2\/6\s*chapters?\b/i.test(en.text), "英文旧单位不应再出现");

  const dict = enDictionary();
  assert.equal(dict["{0}/{1} 个学习项"], "{0}/{1} learning items");
  assert.ok(!Object.hasOwn(dict, "{0}/{1} 章"), "旧进度词条应移除，避免误用");
});
