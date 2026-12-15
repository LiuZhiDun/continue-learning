import test from "node:test";
import assert from "node:assert/strict";
import { readPlan, updatePlan, planView, planViewOf, nodeTagFilter, reorderPlan } from "../src/core/plan.mjs";
import { addCards } from "../src/core/cards.mjs";
import { buildQueue } from "../src/core/queue.mjs";
import { tempStore } from "./helpers.mjs";

test("plan：节点 upsert、状态与完成度", async () => {
  const { store } = await tempStore();
  updatePlan(store, {
    goal: { title: "Agent 入门" },
    nodes: [
      { id: "u1", title: "基础概念", kind: "concept", tags: ["agent"] },
      { id: "u2", title: "调用链", kind: "practice", dependsOn: ["u1"] },
    ],
  });
  updatePlan(store, { nodeId: "u1", status: "done" });
  const view = planView(store);
  assert.equal(view.nodes.length, 2);
  assert.equal(view.progress.done, 1);
  assert.equal(view.progress.percent, 50);
  assert.equal(view.goal.title, "Agent 入门");
  updatePlan(store, { nodes: [{ id: "u1", title: "基础概念（修订）", kind: "concept" }] });
  assert.equal(readPlan(store).nodes.find((node) => node.id === "u1").title, "基础概念（修订）");
});

test("plan：节点 tag 过滤驱动出卡", async () => {
  const { store } = await tempStore();
  updatePlan(store, { nodes: [{ id: "u1", title: "基础概念", tags: ["agent"] }] });
  await addCards(store, {
    project: "p",
    cards: [
      { front: "a", tags: ["agent"], source: { kind: "self" } },
      { front: "b", tags: ["other"], source: { kind: "self" } },
    ],
  });
  const tags = nodeTagFilter(store, "u1");
  const queue = buildQueue(store, { now: new Date(), project: "p", mode: "standard", tags });
  assert.equal(queue.items.length, 1);
  assert.equal(queue.items[0].front, "a");
  assert.throws(() => nodeTagFilter(store, "nope"), /不存在/);
});

test("plan：坏文件 fail-closed", async () => {
  const { store } = await tempStore();
  const fs = await import("node:fs");
  const path = await import("node:path");
  fs.writeFileSync(path.join(store.dir, "plan.json"), "{not json");
  assert.throws(() => readPlan(store), /无法解析/);
});

test("plan：原子写（无 .tmp 残留）与写后不二次读盘", async () => {
  const fs = await import("node:fs");
  const { store } = await tempStore();
  const returned = updatePlan(store, { nodes: [{ id: "u1", title: "基础", kind: "concept" }] });
  assert.equal(returned.nodes.length, 1);
  assert.ok(returned.updatedAt);
  const files = fs.readdirSync(store.dir);
  assert.ok(files.includes("plan.json"));
  assert.equal(files.some((name) => name.startsWith("plan.json.tmp")), false, "原子写后不应残留临时文件");
  assert.deepEqual(planViewOf(returned), planView(store));
  // 连续更新不损坏文件
  updatePlan(store, { nodeId: "u1", status: "active" });
  assert.equal(readPlan(store).nodes[0].status, "active");
});

test("plan：节点自然排序与拖动排序持久化（树形路径）", async () => {
  const { store } = await tempStore();
  updatePlan(store, {
    nodes: [
      { id: "n2", title: "阶段二", kind: "concept" },
      { id: "n1.6", title: "分支六", kind: "practice" },
      { id: "n1.1", title: "分支一", kind: "concept" },
      { id: "n1", title: "阶段一", kind: "concept" },
    ],
  });
  assert.deepEqual(planView(store).nodes.map((node) => node.id), ["n1", "n1.1", "n1.6", "n2"], "默认按 id 自然排序");
  const reordered = reorderPlan(store, ["n2", "n1", "n1.6", "n1.1"]);
  assert.deepEqual(reordered.nodes.map((node) => node.id), ["n2", "n1", "n1.6", "n1.1"], "保存后按自定义 order 显示");
  assert.deepEqual(readPlan(store).nodes.map((node) => node.order), [0, 1, 2, 3], "order 写入 plan.json");
  assert.throws(() => reorderPlan(store, ["n2"]), /ids 必须/, "不能缺节点");
  assert.throws(() => reorderPlan(store, ["n2", "n2", "n1.6", "n1.1"]), /ids 必须/, "不能重复");
  assert.throws(() => reorderPlan(store, ["n2", "n1", "n1.6", "nope"]), /ids 必须/, "不能有未知节点");
  const added = updatePlan(store, { nodes: [{ id: "n3", title: "阶段三", kind: "project" }] });
  assert.equal(added.nodes[added.nodes.length - 1].id, "n3", "已有自定义顺序时新增节点排到末尾");
  assert.ok(Number.isFinite(readPlan(store).nodes.find((node) => node.id === "n3").order));
});

test("plan：修订节点只更新传入字段并保留 order（BUG-126 回归）", async () => {
  const { store } = await tempStore();
  updatePlan(store, {
    nodes: [
      { id: "u1", title: "基础", kind: "practice", status: "active", summary: "原有摘要", dependsOn: ["u0"], tags: ["agent"], cards: 2 },
      { id: "u2", title: "后续", kind: "concept" },
    ],
  });
  reorderPlan(store, ["u2", "u1"]);
  updatePlan(store, { nodes: [{ id: "u1", title: "基础（修订）" }] });
  let u1 = readPlan(store).nodes.find((node) => node.id === "u1");
  assert.equal(u1.title, "基础（修订）");
  assert.equal(u1.kind, "practice");
  assert.equal(u1.status, "active");
  assert.equal(u1.summary, "原有摘要");
  assert.deepEqual(u1.dependsOn, ["u0"]);
  assert.deepEqual(u1.tags, ["agent"]);
  assert.equal(u1.cards, 2);
  assert.equal(u1.order, 1, "部分修订不应丢掉已有 order");
  assert.deepEqual(planView(store).nodes.map((node) => node.id), ["u2", "u1"]);
  updatePlan(store, { nodes: [{ id: "u1", order: 0 }] });
  u1 = readPlan(store).nodes.find((node) => node.id === "u1");
  assert.equal(u1.summary, "原有摘要");
  assert.equal(u1.tags[0], "agent");
});

test("plan：schemaVersion 2 迁移旧文件前先备份", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { store } = await tempStore();
  const file = path.join(store.dir, "plan.json");
  fs.writeFileSync(file, JSON.stringify({
    schemaVersion: 1,
    updatedAt: "2026-12-15T00:00:00+08:00",
    nodes: [{ id: "n1", title: "旧计划", kind: "concept", status: "todo", dependsOn: [], tags: [] }],
  }));
  updatePlan(store, { nodeId: "n1", status: "done" });
  const files = fs.readdirSync(store.dir);
  assert.ok(files.includes("plan.json.v1.bak"), "覆盖前应生成旧格式备份");
  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(saved.schemaVersion, 2);
  assert.equal(saved.nodes[0].status, "done");
});


test("plan：归档节点不计入完成度（BUG-128 回归）", async () => {
  const { store } = await tempStore();
  updatePlan(store, {
    nodes: [
      { id: "n1", title: "阶段一", kind: "concept", status: "todo" },
      { id: "n1.1", title: "单元", kind: "concept", status: "done", parentId: "n1" },
      { id: "n1.2", title: "归档项", kind: "concept", status: "archived", parentId: "n1" },
    ],
  });
  const view = planView(store);
  assert.deepEqual(view.progress, { done: 1, total: 2, percent: 50 }, "归档节点不进入总数与完成度");
  assert.equal(view.nodes.length, 3, "归档节点仍保留在节点列表中供状态保存与排序");
});
