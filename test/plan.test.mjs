import test from "node:test";
import assert from "node:assert/strict";
import { readPlan, updatePlan, planView, planViewOf, nodeTagFilter } from "../src/core/plan.mjs";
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
