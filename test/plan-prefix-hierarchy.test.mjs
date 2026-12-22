import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planLeafNodes, planView, updatePlan } from "../src/core/plan.mjs";
import { tempStore } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
const treeStart = client.indexOf("function planTreeOf(nodes) {");
const treeEnd = client.indexOf("\n\n    function naturalCompareId", treeStart);
assert.ok(treeStart >= 0 && treeEnd > treeStart, "缺少 planTreeOf / nextPlanNode 实现");
const panelPlan = new Function(client.slice(treeStart, treeEnd) + "\nreturn { planTreeOf, nextPlanNode };")();

// 与 demo-project 的三层书目录测试计划同形：ch2/ch3 的前置条件是前章叶子，不是父节点。
const bookNodes = [
  { id: "ch1", title: "第一章 记忆如何发生", kind: "concept", status: "done", dependsOn: [] },
  { id: "ch1.1", title: "1.1 记忆的形成", kind: "concept", status: "done", dependsOn: ["ch1"] },
  { id: "ch1.1.1", title: "1.1.1 工作记忆与长时记忆", kind: "concept", status: "done", dependsOn: ["ch1.1"] },
  { id: "ch1.2", title: "1.2 遗忘与间隔", kind: "concept", status: "done", dependsOn: ["ch1"] },
  { id: "ch1.2.1", title: "1.2.1 遗忘曲线与间隔效应", kind: "concept", status: "done", dependsOn: ["ch1.1.1"] },
  { id: "ch2", title: "第二章 把记忆变成能力", kind: "practice", status: "active", dependsOn: ["ch1.1.1"] },
  { id: "ch2.1", title: "2.1 主动回忆", kind: "practice", status: "active", dependsOn: ["ch2"] },
  { id: "ch2.1.1", title: "2.1.1 闭卷提取练习", kind: "practice", status: "active", dependsOn: ["ch2.1"] },
  { id: "ch2.2", title: "2.2 交错与迁移", kind: "practice", status: "todo", dependsOn: ["ch2"] },
  { id: "ch2.2.1", title: "2.2.1 混合题型练习", kind: "practice", status: "todo", dependsOn: ["ch2.2", "ch2.1.1"] },
  { id: "ch3", title: "第三章 把方法用起来", kind: "project", status: "todo", dependsOn: ["ch2.1.1"] },
  { id: "ch3.1", title: "3.1 费曼复述", kind: "project", status: "todo", dependsOn: ["ch3"] },
  { id: "ch3.1.1", title: "3.1.1 用自己的话讲清", kind: "project", status: "todo", dependsOn: ["ch3.1"] },
  { id: "ch3.2", title: "3.2 知识链接与迁移", kind: "project", status: "todo", dependsOn: ["ch3"] },
  { id: "ch3.2.1", title: "3.2.1 设计下一次学习", kind: "project", status: "todo", dependsOn: ["ch3.2", "ch3.1.1"] },
];

test("BUG-159 回归：三层书目录只按 id 前缀挂父节点，前置依赖不改变树、叶子、进度与下一步", async () => {
  const tree = panelPlan.planTreeOf(bookNodes);
  assert.deepEqual(tree.roots.map((node) => node.id), ["ch1", "ch2", "ch3"], "三章应平级作为根阶段，dependsOn 不能把后章挂到前章叶子下");
  assert.deepEqual((tree.childrenOf.get("ch1") ?? []).map((node) => node.id), ["ch1.1", "ch1.2"]);
  assert.deepEqual((tree.childrenOf.get("ch1.1") ?? []).map((node) => node.id), ["ch1.1.1"]);
  assert.deepEqual((tree.childrenOf.get("ch2") ?? []).map((node) => node.id), ["ch2.1", "ch2.2"]);
  assert.deepEqual((tree.childrenOf.get("ch2.1") ?? []).map((node) => node.id), ["ch2.1.1"]);
  assert.deepEqual((tree.childrenOf.get("ch3") ?? []).map((node) => node.id), ["ch3.1", "ch3.2"]);
  assert.equal(tree.parentOf.get("ch2"), undefined, "ch2 依赖 ch1.1.1 不等于属于 ch1.1.1");
  assert.equal(tree.parentOf.get("ch3"), undefined, "ch3 依赖 ch2.1.1 不等于属于 ch2.1.1");
  assert.equal((tree.childrenOf.get("ch1.1.1") ?? []).length, 0, "被依赖的叶子不能变成容器");
  assert.equal((tree.childrenOf.get("ch2.1.1") ?? []).length, 0, "进行中的叶子不能变成容器");

  const { store } = await tempStore();
  updatePlan(store, { nodes: bookNodes });
  const view = planView(store);
  const leafIds = planLeafNodes(view.nodes).map((node) => node.id);
  assert.deepEqual(leafIds, ["ch1.1.1", "ch1.2.1", "ch2.1.1", "ch2.2.1", "ch3.1.1", "ch3.2.1"], "只把没有前缀子节点的学习项算叶子");
  assert.deepEqual(view.progress, { done: 2, total: 6, percent: 33 }, "完成度应为 2/6，而不是旧实现的 1/4");
  assert.equal(view.activeNode?.id, "ch2.1.1", "活跃叶子不能被误判成容器");
  assert.equal(panelPlan.nextPlanNode(view)?.id, "ch2.1.1", "下一步应落到可执行的活跃叶子，而不是第二章容器");
});

test("BUG-159 回归：任意层前缀仍有效，找不到前缀父亲的节点一律为根", async () => {
  const nodes = [
    { id: "n1", title: "第一层", status: "todo" },
    { id: "n1.1", title: "第二层", status: "todo" },
    { id: "n1.1a", title: "第三层字母", status: "todo" },
    { id: "n1.1a.1", title: "第四层数字", status: "todo" },
    { id: "n1.1a.1b", title: "第五层混合", status: "todo" },
    { id: "detached", title: "无前缀且依赖叶子", status: "todo", dependsOn: ["n1.1a.1b"] },
    { id: "missing-dep", title: "依赖不存在", status: "todo", dependsOn: ["ghost"] },
  ];
  const tree = panelPlan.planTreeOf(nodes);
  assert.deepEqual(tree.roots.map((node) => node.id), ["n1", "detached", "missing-dep"], "只有 id 前缀能决定层级，依赖不存在或指向叶子都不影响根");
  assert.deepEqual((tree.childrenOf.get("n1.1a.1b") ?? []).length, 0, "被其他节点依赖的前缀叶子仍应是叶子");
  assert.equal(tree.parentOf.get("n1.1a.1"), "n1.1a");
  assert.equal(tree.parentOf.get("n1.1a.1b"), "n1.1a.1");

  const { store } = await tempStore();
  updatePlan(store, { nodes });
  const view = planView(store);
  assert.equal(view.progress.total, 3, "叶子应是深层前缀节点 n1.1a.1b 与两个独立根，而非被依赖关系重算");
  assert.ok(planLeafNodes(view.nodes).some((node) => node.id === "n1.1a.1b"), "深层前缀叶子不能因 dependsOn 被排除");
});
