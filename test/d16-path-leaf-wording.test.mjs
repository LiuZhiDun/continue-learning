import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { updatePlan, planView, planLeafNodes } from "../src/core/plan.mjs";
import { tempStore } from "./helpers.mjs";

const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

function enDictionary() {
  const start = client.indexOf("const EN = {");
  const end = client.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到 EN 词条");
  return new Function(`${client.slice(start, end)}\n};\nreturn EN;`)();
}

function renderPath(plan, lang = "zh") {
  const en = enDictionary();
  const t = (key, args = []) => {
    const template = lang === "en" ? en[key] : key;
    assert.notEqual(template, undefined, `缺少 ${lang} 词条：${key}`);
    return String(template).replace(/\{(\d+)\}/g, (match, index) => (args[Number(index)] === undefined ? match : String(args[Number(index)])));
  };
  const h = (tag, props, ...children) => {
    const flat = children.flat(Infinity);
    if (typeof tag === "function") return tag({ ...(props ?? {}), children: flat });
    return { tag, props: props ?? {}, children: flat };
  };
  const useState = (initial) => [typeof initial === "function" ? initial() : initial, () => {}];
  // 只保留屏上可见文字；真实组件在浏览器里由 h 渲染，这里用同签名的轻量组件观察输出。
  const Card = ({ children }) => h("section", null, children);
  const Kicker = ({ children }) => h("div", null, children);
  const Hero = ({ kicker, title, sub, actions = [], stats = [] }) => h("header", null,
    h("div", null, kicker),
    h("div", null, title),
    sub ? h("div", null, sub) : null,
    h("div", null, actions),
    h("div", null, stats.map(([label, value]) => h("div", null, String(value), " ", label))));
  const Btn = ({ children }) => h("button", null, children);
  const Chip = ({ children }) => h("span", null, children);
  const start = client.indexOf("    function planTreeOf(");
  const end = client.indexOf("\n    function ScreenHint(", start);
  assert.ok(start >= 0 && end > start, "找不到路径屏实现");
  const ScreenPath = new Function("h", "useState", "t", "Card", "Kicker", "Hero", "Btn", "Chip", `${client.slice(start, end)}\nreturn ScreenPath;`)(h, useState, t, Card, Kicker, Hero, Btn, Chip);
  const tree = ScreenPath({ data: { plan }, onCopy() {}, onFill() {}, onReload() {}, onToast() {} });
  const flattenText = (node, out = []) => {
    if (node === null || node === undefined || typeof node === "boolean") return out;
    if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return out; }
    if (Array.isArray(node)) { for (const child of node) flattenText(child, out); return out; }
    if (typeof node === "object") flattenText(node.children, out);
    return out;
  };
  return {
    tree,
    heroText: flattenText(tree.children[0]).join(""),
    allText: flattenText(tree).join(""),
  };
}

async function demoPath() {
  const { store } = await tempStore();
  // 隔离的 demo-project 形态样例：根是阶段，下面既有章容器，也有节和章级叶子。
  updatePlan(store, {
    nodes: [
      { id: "n1", title: "阶段一 记忆基础", kind: "concept", status: "todo" },
      { id: "n1.1", title: "第一章 记忆如何发生", kind: "concept", status: "done", dependsOn: ["n1"] },
      { id: "n1.1.1", title: "1.1 记忆是什么", kind: "concept", status: "done", dependsOn: ["n1.1"] },
      { id: "n1.1.2", title: "1.2 记忆如何编码", kind: "concept", status: "todo", dependsOn: ["n1.1.1"] },
      { id: "n1.2", title: "第二章 把记忆变成能力", kind: "practice", status: "active", dependsOn: ["n1.1.2"] },
      { id: "n1.2.1", title: "2.1 提取练习", kind: "practice", status: "todo", dependsOn: ["n1.2"] },
      { id: "n1.3", title: "第三章 复盘与迁移", kind: "project", status: "todo", dependsOn: ["n1.2.1"] },
    ],
  });
  return { store, plan: planView(store) };
}

test("D16：隔离 demo-project 的叶子含节与章时，路径统计按「学习项」展示且数值不变", async () => {
  const { store, plan } = await demoPath();
  assert.deepEqual(plan.progress, { done: 1, total: 4, percent: 25 }, "复现基线：4 个叶子中仅 1 个完成；叶子不全是章");
  assert.deepEqual(planLeafNodes(plan.nodes).map((node) => node.id), ["n1.1.1", "n1.1.2", "n1.2.1", "n1.3"], "分母含两个节、一个节级实践、一个章级叶子");
  assert.ok(plan.nodes.some((node) => node.id === "n1.3" && node.title.startsWith("第三章")), "样例含真实章级叶子，不能把所有节点统一改叫节");
  assert.equal(planLeafNodes(plan.nodes).filter((node) => node.id.split(".").length === 2).length, 1, "4 个叶子里只有 1 个是深度 1 的章");

  const zh = renderPath(plan);
  assert.ok(zh.heroText.includes("学习路径 · 4 个学习项"), `顶部应称 4 个学习项，实际：${zh.heroText}`);
  assert.ok(zh.heroText.includes("1 已完成学习项") && zh.heroText.includes("4 全部学习项") && zh.heroText.includes("25% 学习项完成度"), `三项摘要都应明确是学习项口径，实际：${zh.heroText}`);
  assert.ok(zh.allText.includes("1/4 个学习项已完成"), "阶段进度条也应写清分母是学习项");
  assert.ok(!zh.heroText.includes("全部章节") && !zh.heroText.includes("学习路径 · 4 章"), "叶子总数不能再称章或全部章节");
  assert.ok(zh.allText.includes("章 1.2") && zh.allText.includes("先学这一章") && zh.allText.includes("第二章 把记忆变成能力"), "选中真实章级节点时仍保留章的标题与动作语义");

  const en = renderPath(plan, "en");
  assert.ok(en.heroText.includes("Learning path · 4 learning items"), `英文顶部也应称 learning items：${en.heroText}`);
  assert.ok(en.heroText.includes("1 Completed learning items") && en.heroText.includes("4 All learning items") && en.heroText.includes("25% Learning item completion"), `英文三项摘要应指向学习项：${en.heroText}`);
  assert.ok(en.allText.includes("1/4 learning items done"), "英文阶段进度应指向 learning items");
  assert.ok(en.allText.includes("Chapter 1.2") && en.allText.includes("Learn this chapter first"), "英文真实章级节点仍保留 Chapter / this chapter");

  // 同一棵树里把活跃叶子换成节：统计口径仍是学习项，详情的节标题与动作保持原语义。
  updatePlan(store, { nodeId: "n1.1.2", status: "active" });
  const withSection = planView(store);
  assert.equal(withSection.activeNode?.id, "n1.1.2");
  assert.deepEqual(withSection.progress, { done: 1, total: 4, percent: 25 }, "只改状态标签不应改变叶子和摘要口径");
  const section = renderPath(withSection);
  assert.ok(section.allText.includes("节 1.1.2") && section.allText.includes("先学这一节") && section.allText.includes("1.2 记忆如何编码"), "选中节级叶子时仍用节标题与先学这一节，不能把标题层级也改成学习项");
  assert.ok(section.heroText.includes("学习路径 · 4 个学习项") && section.allText.includes("1/4 个学习项已完成"));
});

test("D16：路径页学习项统计的中英词条成对，旧章节统计词条与断言同步移除", () => {
  const pairs = [
    ["{0} 个学习项", "{0} learning items"],
    ["已完成学习项", "Completed learning items"],
    ["全部学习项", "All learning items"],
    ["学习项完成度", "Learning item completion"],
    ["{0}/{1} 个学习项已完成", "{0}/{1} learning items done"],
    ["选择左侧任一节点查看详情", "Select a node on the left to see details"],
  ];
  for (const [zh, en] of pairs) {
    assert.ok(client.includes(`${JSON.stringify(zh)}: ${JSON.stringify(en)}`), `缺少或错配中英词条：${zh} → ${en}`);
  }
  const start = client.indexOf("function ScreenPath(");
  const end = client.indexOf("function ScreenHint(", start);
  const pathBlock = client.slice(start, end);
  assert.ok(pathBlock.includes('t("{0} 个学习项", [progress.total])') && pathBlock.includes('t("已完成学习项")') && pathBlock.includes('t("全部学习项")') && pathBlock.includes('t("学习项完成度")'), "路径屏顶部计数与三项摘要都应使用学习项口径");
  assert.ok(pathBlock.includes('t("{0}/{1} 个学习项已完成", [stats.done, stats.total])'), "阶段进度应标明学习项单位");
  assert.ok(!pathBlock.includes('t("全部章节")') && !pathBlock.includes('t("完成度")') && !pathBlock.includes('t("{0} 章", [progress.total])'), "叶子总数不得再归为章/全部章节/泛称完成度");
  assert.ok(pathBlock.includes('t("选择左侧任一节点查看详情")'), "空详情提示按任意节点称呼，不再把任意层级节点统称章");
  assert.ok(pathBlock.includes('t(selectedMeta?.depth >= 2 ? "节 {0}" : "章 {0}", [selectedLabel])') && pathBlock.includes('t(selectedMeta?.depth >= 2 ? "先学这一节" : "先学这一章")'), "真实章/节的详情标题与动作保持原语义");
});
